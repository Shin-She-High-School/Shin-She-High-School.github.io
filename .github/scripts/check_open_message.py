import concurrent.futures
import hashlib
import html
import http.client
import json
import os
import random
import re
import ssl
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

BASE_URL = "https://school.tc.edu.tw/open-message/064328"
FIRST_PAGE_URL = f"{BASE_URL}/page/1"
ROOT_DIR = Path(__file__).resolve().parent.parent.parent
STATE_FILE = ROOT_DIR / ".github" / "data" / "open_message_seen.json"
ARCHIVE_FILE = ROOT_DIR / "open-message" / "announcements.json"
MAX_PAGES = 200
CHECK_RECENT_DETAIL_COUNT = 20
TW_TZ = timezone(timedelta(hours=8))
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
TR_PATTERN = re.compile(r"<tr>([\s\S]*?)</tr>", re.IGNORECASE)
LINK_PATTERN = re.compile(
    r'<a[^>]*id="news_id_(\d+)"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)</a>',
    re.IGNORECASE,
)
DATE_PATTERN = re.compile(r"<td>\s*(\d{4}-\d{2}-\d{2})\s*</td>", re.IGNORECASE)
NEXT_PAGE_PATTERN = re.compile(
    r'<a[^>]*href="([^"]+/page/\d+[^"]*)"[^>]*>\s*後頁',
    re.IGNORECASE,
)
DETAIL_UPDATED_PATTERN = re.compile(r"更新時間:\s*([0-9]{4}-[0-9]{2}-[0-9]{2}\s+[0-9]{2}:[0-9]{2}:[0-9]{2})")
DETAIL_START_AT_PATTERN = re.compile(r"<th[^>]*>\s*日期起迄\s*</th>\s*<td[^>]*>[\s\S]*?([0-9]{4}-[0-9]{2}-[0-9]{2}\s+[0-9]{2}:[0-9]{2})", re.IGNORECASE)
DETAIL_UNIT_PATTERN = re.compile(r"<th>\s*公告單位\s*</th>\s*<td>([\s\S]*?)</td>", re.IGNORECASE)
DETAIL_KIND_PATTERN = re.compile(r"<th>\s*訊息分類\s*</th>\s*<td>([\s\S]*?)</td>", re.IGNORECASE)


def now_tw_str() -> str:
    return datetime.now(TW_TZ).strftime("%Y-%m-%d %H:%M:%S")


def fetch_html(url: str, max_retries: int = 5) -> str:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-TW,zh;q=0.9,en-US;q=0.8,en;q=0.7",
        "Connection": "close",
    }
    last_err: Exception | None = None
    for attempt in range(max_retries):
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                body = resp.read().decode("utf-8", errors="replace")
            if "錯誤的學校代號" in body:
                raise RuntimeError(f"網站回傳錯誤訊息：{body[:100]}")
            return body
        except urllib.error.HTTPError as err:
            last_err = err
            if err.code not in (429, 500, 502, 503, 504) or attempt == max_retries - 1:
                raise
        except (urllib.error.URLError, ConnectionResetError, TimeoutError, http.client.HTTPException, ssl.SSLError, OSError) as err:
            last_err = err
            if attempt == max_retries - 1:
                raise
        delay = 1.5 * (2 ** attempt) + random.uniform(0.2, 0.8)
        print(f"[retry {attempt + 1}/{max_retries - 1}] {url} 發生連線異常 ({last_err})，{delay:.1f}s 後重試...")
        time.sleep(delay)
    raise RuntimeError(f"無法取得頁面 {url}: {last_err}")


def clean_text(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw)
    return html.unescape(re.sub(r"\s+", " ", text).strip())


def parse_messages(page_html: str, page_url: str = FIRST_PAGE_URL) -> list[dict]:
    items = []
    for tr_match in TR_PATTERN.finditer(page_html):
        tr_html = tr_match.group(1)
        date_match = DATE_PATTERN.search(tr_html)
        if not date_match:
            continue
        date = date_match.group(1).strip()
        link_match = LINK_PATTERN.search(tr_html)
        if link_match:
            news_id = link_match.group(1).strip()
            href = link_match.group(2).strip()
            title = clean_text(link_match.group(3))
            full_url = href if href.startswith("http") else f"https://school.tc.edu.tw{href}"
            is_internal = False
        else:
            tds = re.findall(r"<td>([\s\S]*?)</td>", tr_html, re.IGNORECASE)
            if len(tds) < 3:
                continue
            cell_html = re.sub(r"<span[^>]*>[\s\S]*?</span>", " ", tds[1], flags=re.IGNORECASE)
            title = clean_text(cell_html)
            if not title:
                continue
            digest = hashlib.sha1(f"{date}|{title}".encode("utf-8")).hexdigest()[:12]
            news_id = f"internal_{digest}"
            full_url = page_url
            is_internal = True
        items.append(
            {
                "id": news_id,
                "title": title,
                "date": date,
                "url": full_url,
                "is_internal": is_internal,
            }
        )
    return items


def fetch_detail_meta(item: dict) -> dict:
    if item.get("is_internal") or "/view-news/" not in item.get("url", ""):
        return {}
    try:
        detail_html = fetch_html(item["url"])
        upd_m = DETAIL_UPDATED_PATTERN.search(detail_html)
        start_m = DETAIL_START_AT_PATTERN.search(detail_html)
        unit_m = DETAIL_UNIT_PATTERN.search(detail_html)
        kind_m = DETAIL_KIND_PATTERN.search(detail_html)
        return {
            "updated_at": upd_m.group(1).strip() if upd_m else "",
            "start_at": start_m.group(1).strip() if start_m else "",
            "unit": clean_text(unit_m.group(1)) if unit_m else "",
            "kind": clean_text(kind_m.group(1)) if kind_m else "",
        }
    except Exception:
        return {}


def enrich_items_with_details(items: list[dict]) -> None:
    targets = [it for it in items if not it.get("is_internal") and "/view-news/" in it.get("url", "")]
    if not targets:
        return
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        futures = {pool.submit(fetch_detail_meta, it): it for it in targets}
        for fut in concurrent.futures.as_completed(futures):
            it = futures[fut]
            meta = fut.result() or {}
            if meta.get("updated_at"):
                it["updated_at"] = meta["updated_at"]
            if meta.get("start_at"):
                it["start_at"] = meta["start_at"]
            if meta.get("unit"):
                it["unit"] = meta["unit"]
            if meta.get("kind"):
                it["kind"] = meta["kind"]


def fetch_all_pages() -> tuple[list[dict], int]:
    all_items: list[dict] = []
    seen_in_crawl: set[str] = set()
    visited_urls: set[str] = set()
    next_url: str | None = FIRST_PAGE_URL
    page_count = 0

    while next_url and next_url not in visited_urls and page_count < MAX_PAGES:
        if page_count > 0:
            time.sleep(0.25)
        visited_urls.add(next_url)
        page_count += 1
        page_html = fetch_html(next_url)
        page_items = parse_messages(page_html, next_url)
        if not page_items:
            break
        for it in page_items:
            if it["id"] not in seen_in_crawl:
                seen_in_crawl.add(it["id"])
                all_items.append(it)
        next_match = NEXT_PAGE_PATTERN.search(page_html)
        if next_match:
            href = html.unescape(next_match.group(1).strip())
            next_url = href if href.startswith("http") else f"https://school.tc.edu.tw{href}"
        else:
            next_url = None

    return all_items, page_count


def format_items_for_gas(items: list[dict]) -> list[dict]:
    formatted = []
    for it in items:
        prefix = "【內容更新】" if it.get("is_updated") else ("【內部文件】" if it.get("is_internal") else "")
        parts = []
        if it.get("updated_at"):
            parts.append(f"更新時間: {it['updated_at']}")
        elif it.get("start_at"):
            parts.append(f"上架時間: {it['start_at']}")
        elif it.get("date"):
            parts.append(it["date"])
        if it.get("unit"):
            parts.append(it["unit"])
        if it.get("kind"):
            parts.append(it["kind"])
        formatted.append(
            {
                "id": it["id"],
                "title": f"{prefix}{it['title']}",
                "date": " ｜ ".join(parts) if parts else it.get("date", ""),
                "url": it["url"],
            }
        )
    return formatted


def notify_gas(webhook_url: str, items: list[dict], secret: str = "") -> None:
    payload = json.dumps(
        {"secret": secret, "source_url": BASE_URL, "items": format_items_for_gas(items)},
        ensure_ascii=False,
    ).encode("utf-8")
    req = urllib.request.Request(
        webhook_url,
        data=payload,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=25) as resp:
        resp_text = resp.read().decode("utf-8", errors="replace")
        if resp.status >= 400:
            raise RuntimeError(f"GAS Webhook HTTP {resp.status}: {resp_text[:200]}")
        print(f"GAS Webhook 回應 ({resp.status}): {resp_text[:200]}")


def load_state() -> tuple[list[str], dict[str, str]] | None:
    if not STATE_FILE.exists():
        return None
    raw = json.loads(STATE_FILE.read_text(encoding="utf-8"))
    if isinstance(raw, list):
        return [str(x) for x in raw], {}
    return [str(x) for x in raw.get("ids", [])], dict(raw.get("updated_at", {}))


def save_state(ids: list[str], updated_map: dict[str, str]) -> None:
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(
        json.dumps({"ids": ids, "updated_at": updated_map}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def update_archive(live_items: list[dict], timestamp: str) -> tuple[int, int]:
    existing_map: dict[str, dict] = {}
    if ARCHIVE_FILE.exists():
        raw = json.loads(ARCHIVE_FILE.read_text(encoding="utf-8"))
        for rec in raw.get("items", []):
            existing_map[str(rec["id"])] = rec

    live_ids = set()
    merged_list: list[dict] = []

    for it in live_items:
        nid = str(it["id"])
        live_ids.add(nid)
        prev = existing_map.get(nid, {})
        record = {
            "id": nid,
            "title": it["title"],
            "date": it["date"],
            "url": it["url"],
            "is_internal": bool(it.get("is_internal")),
            "is_removed": False,
            "removed_at": "",
            "updated_at": it.get("updated_at") or prev.get("updated_at", ""),
            "start_at": it.get("start_at") or prev.get("start_at", ""),
            "unit": it.get("unit") or prev.get("unit", ""),
            "kind": it.get("kind") or prev.get("kind", ""),
            "first_seen_at": prev.get("first_seen_at") or timestamp,
            "last_seen_at": timestamp,
        }
        merged_list.append(record)

    removed_count = 0
    for nid, prev in existing_map.items():
        if nid not in live_ids:
            removed_rec = dict(prev)
            if not removed_rec.get("is_removed"):
                removed_rec["is_removed"] = True
                removed_rec["removed_at"] = timestamp
            removed_count += 1
            merged_list.append(removed_rec)

    merged_list.sort(
        key=lambda x: (
            x.get("date", ""),
            int(x["id"]) if str(x["id"]).isdigit() else 0,
        ),
        reverse=True,
    )

    internal_count = sum(1 for x in merged_list if x.get("is_internal"))
    active_count = sum(1 for x in merged_list if not x.get("is_removed"))

    archive_obj = {
        "source_url": BASE_URL,
        "last_checked_at": timestamp,
        "total_count": len(merged_list),
        "active_count": active_count,
        "removed_count": removed_count,
        "internal_count": internal_count,
        "items": merged_list,
    }
    ARCHIVE_FILE.parent.mkdir(parents=True, exist_ok=True)
    ARCHIVE_FILE.write_text(
        json.dumps(archive_obj, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return len(merged_list), removed_count


def main() -> int:
    test_send = "--test" in sys.argv or os.environ.get("TEST_SEND", "").lower() == "true"
    webhook_url = os.environ.get("GAS_WEBHOOK_URL", "").strip()
    webhook_secret = os.environ.get("GAS_WEBHOOK_SECRET", "").strip()
    timestamp = now_tw_str()

    items, page_count = fetch_all_pages()
    print(f"共抓取 {page_count} 頁，成功解析 {len(items)} 筆公告")
    if not items:
        return 0

    recent_items = items[:CHECK_RECENT_DETAIL_COUNT]
    enrich_items_with_details(recent_items)

    state = load_state()
    if state is None:
        seen_ids = [it["id"] for it in items]
        updated_map = {it["id"]: it["updated_at"] for it in recent_items if it.get("updated_at")}
        save_state(seen_ids, updated_map)
        total_arc, rem_arc = update_archive(items, timestamp)
        print(f"首次建立基準清單，共記錄 {len(seen_ids)} 筆公告（歸檔 {total_arc} 筆，已下架 {rem_arc} 筆）")
        if test_send and webhook_url:
            notify_gas(webhook_url, [items[0]], webhook_secret)
        return 0

    seen_ids, updated_map = state
    seen_set = set(seen_ids)
    new_items = [it for it in items if it["id"] not in seen_set]

    extra_new = [it for it in new_items if not it.get("updated_at") and not it.get("is_internal")]
    if extra_new:
        enrich_items_with_details(extra_new)

    modified_items = []
    if updated_map:
        for it in recent_items:
            nid = it["id"]
            new_upd = it.get("updated_at", "")
            old_upd = updated_map.get(nid, "")
            if nid in seen_set and new_upd and old_upd and new_upd != old_upd:
                it["is_updated"] = True
                modified_items.append(it)

    notify_items = new_items + modified_items

    if test_send and not notify_items:
        if not webhook_url:
            raise RuntimeError("尚未設定 GAS_WEBHOOK_URL Secret，無法寄送測試通知")
        print("測試模式：寄送最新 1 筆公告至 GAS Webhook")
        notify_gas(webhook_url, [items[0]], webhook_secret)

    if notify_items:
        print(f"發現 {len(new_items)} 筆新公告、{len(modified_items)} 筆內容更新：")
        for it in notify_items[:20]:
            tag = "[更新]" if it.get("is_updated") else "[新增]"
            print(f"  - {tag} [{it.get('updated_at') or it['date']}] ({it['id']}) {it['title']}")
        if not webhook_url:
            raise RuntimeError("發現新公告或更新但尚未設定 GAS_WEBHOOK_URL Secret")
        notify_gas(webhook_url, notify_items, webhook_secret)

        merged_ids = list(dict.fromkeys([it["id"] for it in items] + seen_ids))
        for it in recent_items + new_items:
            if it.get("updated_at"):
                updated_map[it["id"]] = it["updated_at"]
        recent_keep_ids = set(it["id"] for it in items[:100])
        updated_map = {k: v for k, v in updated_map.items() if k in recent_keep_ids}
        save_state(merged_ids, updated_map)
    else:
        changed_map = False
        for it in recent_items:
            if it.get("updated_at") and it["id"] not in updated_map:
                updated_map[it["id"]] = it["updated_at"]
                changed_map = True
        if changed_map:
            save_state(seen_ids, updated_map)
        print("目前無新公告或更新異動")

    total_arc, rem_arc = update_archive(items, timestamp)
    print(f"已更新統整歸檔：共 {total_arc} 筆（含已下架 {rem_arc} 筆）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
