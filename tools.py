import os

# ---------- Web search ----------
def web_search(query: str, max_results: int = 5) -> str:
    """DuckDuckGo search. Returns formatted results or error string."""
    try:
        from ddgs import DDGS
    except ImportError:
        try:
            from duckduckgo_search import DDGS
        except ImportError:
            return "[Web search failed: run 'pip install ddgs']"

    try:
        results = []
        with DDGS() as ddgs:
            for i, r in enumerate(ddgs.text(query, max_results=max_results), 1):
                title = r.get("title", "No title")
                url = r.get("href", "") or r.get("url", "")
                snippet = r.get("body", "") or r.get("description", "")
                results.append(f"[{i}] {title}\n    URL: {url}\n    Snippet: {snippet}")
        if not results:
            return f"No web results found for: {query}"
        return "\n\n".join(results)
    except Exception as e:
        return f"[Web search failed: {e}]"