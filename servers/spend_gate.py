"""spend_gate: ask before anything that costs money. This server NEVER calls a paid API."""
import sys
from typing import Annotated, Literal

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.resolve import Elicit, Resolve
from pydantic import BaseModel, Field

mcp = MCPServer("spend-gate")
CREDITS_PER_MODEL = 30  # example price; set the real one for your provider

class Spend(BaseModel):
    go: Literal["go", "cancel"] = Field(description="Spend the credits?")

def ask_spend() -> Elicit[Spend]:
    return Elicit(f"This makes 1 model, about {CREDITS_PER_MODEL} credits. Go?", Spend)

@mcp.tool()
def make_3d_model(prompt: str, ok: Annotated[Spend, Resolve(ask_spend)]) -> str:
    """Stand-in for a paid text-to-3D call. Asks before it spends."""
    if ok.go == "cancel":
        return "cancelled, nothing spent"
    # >>> Plug YOUR provider in here. This is the only line that would cost money. <<<
    # Left empty on purpose: this tutorial never calls a paid API.
    return f"would call the paid API here for: {prompt}"

if __name__ == "__main__":
    mcp.run(transport="streamable-http", host="127.0.0.1", port=int(sys.argv[1]))
