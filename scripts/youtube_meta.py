import json
import sys

def main():
    url = sys.argv[1] if len(sys.argv) > 1 else ""
    if not url:
        print(json.dumps({}))
        return
    try:
        import yt_dlp
        opts = {
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
            "js_runtimes": {"node": {}},
        }
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
            print(json.dumps({
                "title": info.get("title") or "",
                "description": (info.get("description") or "")[:2000],
                "duration": float(info.get("duration") or 0) or 0,
                "tags": (info.get("tags") or [])[:15],
                "uploader": info.get("uploader") or info.get("channel") or "",
                "thumbnail": info.get("thumbnail") or "",
            }))
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))

if __name__ == "__main__":
    main()
