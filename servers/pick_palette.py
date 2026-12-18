"""pick_palette: the smallest asking tool. One question, one enum, one answer."""
import sys
from typing import Annotated, Literal

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.resolve import Elicit, Resolve
from pydantic import BaseModel, Field

mcp = MCPServer("pick-palette")

class Palette(BaseModel):
    palette: Literal["cozy", "frosty", "neon"] = Field(description="Pick a palette")

def ask_palette() -> Elicit[Palette]:
    return Elicit("Choose a palette", Palette)  # the client shows this as a prompt

@mcp.tool()
def pick_palette(p: Annotated[Palette, Resolve(ask_palette)]) -> str:
    """Ask the user to choose a palette."""
    return f"palette chosen: {p.palette}"  # runs only after the user answered

if __name__ == "__main__":
    mcp.run(transport="streamable-http", host="127.0.0.1", port=int(sys.argv[1]))
