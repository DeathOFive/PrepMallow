# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
try:
    from mcp_server import create_server
except ModuleNotFoundError as error:
    if error.name != "mcp":
        raise
    create_server = None


@unittest.skipUnless(create_server, "optional MCP SDK is not installed")
class AdapterTests(unittest.IsolatedAsyncioTestCase):
    async def test_scope_and_mismatch(self):
        from mcp.server.fastmcp.exceptions import ToolError
        with TemporaryDirectory() as directory:
            source = Path(directory) / "selected.txt"
            source.write_text("sample")
            server = create_server([source], directory)
            _, result = await server.call_tool("verify_file", {"file_id": "1", "sha256": "0" * 64})
            self.assertFalse(result["match"])
            with self.assertRaises(ToolError):
                await server.call_tool("inspect_file", {"file_id": "../private"})
            with self.assertRaises(ToolError):
                await server.call_tool("prepare_image", {"file_id": "1", "output_name": "../x.jpg", "max_kb": 5})
