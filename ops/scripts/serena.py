#!/usr/bin/env python3
"""
serena.py — thin CLI wrapper over serena_client.py for batched serena calls.

Usage:
  python3 ops/scripts/serena.py overview <relative_path>
  python3 ops/scripts/serena.py find '<symbol_name>' [hint_path]
  python3 ops/scripts/serena.py refs  '<symbol_name>' [hint_path]
  python3 ops/scripts/serena.py diag  <relative_path>
  python3 ops/scripts/serena.py impl  '<symbol_name>' [hint_path]
  python3 ops/scripts/serena.py decl  '<symbol_name>' [hint_path]

All paths are relative to the project root. Reuses ONE serena server per
invocation (cold start ~20s, then fast).
"""
import sys
import json
sys.path.insert(0, "/Users/macbook/Developer/php/web-cms/ops/scripts")
import serena_client as s


def main():
    if len(sys.argv) < 2:
        print(__doc__)
        sys.exit(1)

    cmd = sys.argv[1]
    proc = s.start_server()
    try:
        s.initialize(proc)
        if cmd == "overview":
            path = sys.argv[2]
            r = s.call_tool(proc, "get_symbols_overview", {"relative_path": path, "include_overview": True})
            print(s.extract_text(r))
        elif cmd == "find":
            sym = sys.argv[2]
            params = {"name_path_pattern": sym, "include_body": False, "include_info": True}
            if len(sys.argv) > 3:
                params["relative_path"] = sys.argv[3]
            r = s.call_tool(proc, "find_symbol", params)
            print(s.extract_text(r))
        elif cmd == "find-body":
            sym = sys.argv[2]
            params = {"name_path_pattern": sym, "include_body": True, "include_info": True}
            if len(sys.argv) > 3:
                params["relative_path"] = sys.argv[3]
            r = s.call_tool(proc, "find_symbol", params)
            print(s.extract_text(r))
        elif cmd == "refs":
            sym = sys.argv[2]
            params = {"name_path": sym}
            if len(sys.argv) > 3:
                params["relative_path"] = sys.argv[3]
            r = s.call_tool(proc, "find_referencing_symbols", params)
            print(s.extract_text(r))
        elif cmd == "decl":
            sym = sys.argv[2]
            params = {"fully_qualified_name": sym}
            r = s.call_tool(proc, "find_declaration", params)
            print(s.extract_text(r))
        elif cmd == "diag":
            path = sys.argv[2]
            r = s.call_tool(proc, "get_diagnostics_for_file", {"relative_path": path})
            print(s.extract_text(r))
        elif cmd == "tools":
            tools = s.list_tools(proc)
            for t in tools:
                print(f"  {t['name']}: {t.get('description', '')[:80]}")
        # ---- WRITE / REFACTOR commands ----
        elif cmd == "replace":
            # replace <name_path> <relative_path> <new_body_file or ->
            name_path, rel, body_src = sys.argv[2], sys.argv[3], sys.argv[4]
            body = sys.stdin.read() if body_src == "-" else open(body_src).read()
            r = s.call_tool(proc, "replace_symbol_body",
                            {"name_path": name_path, "relative_path": rel, "body": body})
            print(s.extract_text(r))
        elif cmd == "insert-after":
            name_path, rel, body_src = sys.argv[2], sys.argv[3], sys.argv[4]
            body = sys.stdin.read() if body_src == "-" else open(body_src).read()
            r = s.call_tool(proc, "insert_after_symbol",
                            {"name_path": name_path, "relative_path": rel, "body": body})
            print(s.extract_text(r))
        elif cmd == "insert-before":
            name_path, rel, body_src = sys.argv[2], sys.argv[3], sys.argv[4]
            body = sys.stdin.read() if body_src == "-" else open(body_src).read()
            r = s.call_tool(proc, "insert_before_symbol",
                            {"name_path": name_path, "relative_path": rel, "body": body})
            print(s.extract_text(r))
        elif cmd == "rename":
            name_path, rel, new_name = sys.argv[2], sys.argv[3], sys.argv[4]
            r = s.call_tool(proc, "rename_symbol",
                            {"name_path": name_path, "relative_path": rel, "new_name": new_name})
            print(s.extract_text(r))
        elif cmd == "delete":
            name_path, rel = sys.argv[2], sys.argv[3]
            r = s.call_tool(proc, "safe_delete_symbol",
                            {"name_path_pattern": name_path, "relative_path": rel})
            print(s.extract_text(r))
        elif cmd == "replace-text":
            # replace-text <rel> <needle> <repl> [literal|regex]
            rel, needle, repl = sys.argv[2], sys.argv[3], sys.argv[4]
            mode = sys.argv[5] if len(sys.argv) > 5 else "literal"
            r = s.call_tool(proc, "replace_content",
                            {"relative_path": rel, "needle": needle, "repl": repl, "mode": mode})
            print(s.extract_text(r))
        else:
            print(f"Unknown command: {cmd}\n")
            print(__doc__)
            sys.exit(1)
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    main()
