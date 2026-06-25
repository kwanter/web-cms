#!/usr/bin/env python3
"""
serena_client.py — drive serena MCP server over JSON-RPC stdio.

Why this exists:
  serena's MCP tool wrappers (mcp__serena__*) aren't loaded in the current
  ZCode session, but the server itself runs fine via uvx. This script spawns
  one persistent serena server process and exposes its tools through a tiny
  CLI so we can read/write/refactor with serena's symbol-level intelligence.

Usage:
  python3 serena_client.py <tool_name> '<json_params>'
  python3 serena_client.py find_symbol '{"symbol_name":"PostController"}'
  python3 serena_client.py call-tool '{"tool":"list_dir","path":"backend/app/Models"}'

  # Batch mode (avoid cold-start per call): pre-warms server, runs many calls
  echo '{"tool":"find_symbol","params":{"symbol_name":"Post"}}' > /tmp/calls.txt
  python3 serena_client.py --batch /tmp/calls.txt
"""
import json
import os
import subprocess
import sys
import time
import select

PROJECT = "/Users/macbook/Developer/php/web-cms"
SERVER = ["uvx", "--from", "git+https://github.com/oraios/serena",
          "serena", "start-mcp-server", "--context", "ide-assistant",
          "--project", PROJECT]

# File-backed server session so we reuse ONE serena process across invocations
SOCKET_DIR = "/tmp/serena-zcode"
os.makedirs(SOCKET_DIR, exist_ok=True)


def start_server():
    """Spawn serena server, return (proc, stdin, stdout)."""
    proc = subprocess.Popen(
        SERVER, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
        stderr=subprocess.PIPE, bufsize=0,
        text=True,
    )
    return proc


def _send(proc, obj):
    """Send a JSON-RPC object as newline-delimited JSON (serena's transport)."""
    proc.stdin.write(json.dumps(obj) + "\n")
    proc.stdin.flush()


def _read_object(proc, timeout=180, skip_notifications=("notifications/message",)):
    """Read one JSON-RPC object (NDJSON) from server stdout.

    Skips log/progress notifications unless they're errors. Returns the first
    real response (has 'id') or a non-skipped notification.
    """
    deadline = time.time() + timeout
    while time.time() < deadline:
        line = proc.stdout.readline()
        if not line:
            if proc.poll() is not None:
                raise RuntimeError(f"serena server exited (code {proc.returncode})")
            time.sleep(0.05)
            continue
        line = line.strip()
        if not line:
            continue
        try:
            obj = json.loads(line)
        except json.JSONDecodeError:
            continue  # skip non-JSON noise
        method = obj.get("method", "")
        # Surface errors immediately even if they come as notifications
        if method in skip_notifications:
            lvl = obj.get("params", {}).get("level", "")
            if lvl == "error":
                print(f"[serena log/error] {obj.get('params', {}).get('data', '')[:300]}",
                      file=sys.stderr)
            continue
        return obj
    raise TimeoutError(f"timeout reading serena response")


def initialize(proc):
    """MCP handshake: initialize + initialized notification."""
    _send(proc, {
        "jsonrpc": "2.0", "id": 1, "method": "initialize",
        "params": {
            "protocolVersion": "2024-11-05",
            "capabilities": {"roots": {"listChanged": False}},
            "clientInfo": {"name": "zcode-serena-driver", "version": "1.0"},
        },
    })
    resp = _read_object(proc, timeout=180)
    if "error" in resp:
        raise RuntimeError(f"initialize failed: {resp['error']}")
    _send(proc, {"jsonrpc": "2.0", "method": "notifications/initialized"})
    return resp.get("result")


def list_tools(proc):
    """List all serena tools."""
    _send(proc, {"jsonrpc": "2.0", "id": 2, "method": "tools/list", "params": {}})
    resp = _read_object(proc, timeout=60)
    return resp.get("result", {}).get("tools", [])


def call_tool(proc, tool_name, params, req_id=10):
    """Call a serena tool by name."""
    _send(proc, {
        "jsonrpc": "2.0", "id": req_id, "method": "tools/call",
        "params": {"name": tool_name, "arguments": params},
    })
    resp = _read_object(proc, timeout=300)
    if "error" in resp:
        return {"error": resp["error"]}
    return resp.get("result")


def extract_text(result):
    """Pull readable text out of an MCP tool result."""
    if not isinstance(result, dict):
        return str(result)
    content = result.get("content", [])
    out = []
    for item in content:
        if isinstance(item, dict):
            if item.get("type") == "text":
                out.append(item.get("text", ""))
            else:
                out.append(json.dumps(item.get("data", item)))
        else:
            out.append(str(item))
    return "\n".join(out)


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        sys.exit(1)

    batch_mode = args[0] == "--batch"
    if batch_mode:
        calls_file = args[1]
        with open(calls_file) as f:
            calls = [json.loads(l) for l in f if l.strip() and not l.strip().startswith("#")]
    else:
        # Single call: <tool_name> '<json_params>'
        tool_name = args[0]
        params = json.loads(args[1]) if len(args) > 1 else {}
        calls = [{"tool": tool_name, "params": params}]

    proc = start_server()
    try:
        init = initialize(proc)
        print(f"[serena ready: {init.get('serverInfo', {}).get('name', '?')} "
              f"{init.get('serverInfo', {}).get('version', '?')}]", file=sys.stderr)

        for i, call in enumerate(calls):
            tool = call["tool"]
            params = call.get("params", {})
            result = call_tool(proc, tool, params, req_id=100 + i)
            print(f"\n=== {tool}({json.dumps(params)[:120]}) ===", file=sys.stderr)
            if isinstance(result, dict) and "error" in result:
                print(f"ERROR: {json.dumps(result['error'], indent=2)}")
            else:
                print(extract_text(result))
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            proc.kill()


if __name__ == "__main__":
    main()
