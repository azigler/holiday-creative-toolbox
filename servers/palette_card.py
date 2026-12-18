"""palette_card: a holiday-card maker that ASKS before it acts (MCP elicitation)."""
import io, os, sys, textwrap
from pathlib import Path
from typing import Annotated, Literal

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.resolve import Elicit, Resolve
from PIL import Image, ImageDraw, ImageFont
from pydantic import BaseModel, Field

mcp = MCPServer("palette-card")
OUT_DIR = Path(os.environ.get("CARD_OUT_DIR", "./cards"))

# Each palette: (top colour, bottom colour, text colour, snow colour).
PALETTES = {
    "cozy":   ((120, 53, 15),  (217, 119, 6),   (255, 247, 230), (254, 215, 170)),
    "frosty": ((12, 74, 110),  (186, 230, 253), (240, 249, 255), (255, 255, 255)),
    "neon":   ((30, 10, 60),   (190, 24, 93),   (250, 250, 100), (34, 211, 238)),
}

# The shape of each question. The client turns these into a prompt.
class PaletteChoice(BaseModel):
    palette: Literal["cozy", "frosty", "neon"] = Field(description="Card palette")

class Decision(BaseModel):
    decision: Literal["keep", "redo", "cancel"] = Field(description="Save this card?")

def render(prompt: str, palette: str) -> bytes:
    """Draw a 640x400 card in memory. Nothing touches the disk here."""
    top, bottom, ink, snow = PALETTES[palette]
    img = Image.new("RGB", (640, 400), top)
    draw = ImageDraw.Draw(img)
    for y in range(400):  # vertical gradient
        t = y / 399
        draw.line([(0, y), (640, y)], fill=tuple(int(a + (b - a) * t) for a, b in zip(top, bottom)))
    for i in range(40):  # deterministic "snow", kept off the text band
        x, y = (i * 97) % 640, (i * 53) % 400
        if 120 < y < 280:
            continue
        draw.ellipse([x, y, x + 6, y + 6], fill=snow)
    font = ImageFont.load_default(size=34)
    draw.multiline_text((40, 140), "\n".join(textwrap.wrap(prompt, 22)), font=font, fill=ink, spacing=10)
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()

# Ask 1: a resolver returns Elicit(...) and the framework asks the client.
def ask_palette() -> Elicit[PaletteChoice]:
    return Elicit("Pick a palette for your card", PaletteChoice)

# Ask 2 depends on ask 1: it runs only once the palette is known, and shows what it drew.
def ask_decision(prompt: str, pick: Annotated[PaletteChoice, Resolve(ask_palette)]) -> Elicit[Decision]:
    png = render(prompt, pick.palette)
    return Elicit(f"Card drawn in {pick.palette} ({len(png)} bytes). Save it?", Decision)

@mcp.tool()
def make_card(prompt: str,
              pick: Annotated[PaletteChoice, Resolve(ask_palette)],
              ok: Annotated[Decision, Resolve(ask_decision)]) -> str:
    """Make a holiday card. Asks for a palette, then asks keep/redo/cancel before saving."""
    # The body runs only after both answers are in.
    if ok.decision == "cancel":
        return "Cancelled. Nothing was written."
    if ok.decision == "redo":
        return "Not saved. Call make_card again to pick a different palette."
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    path = OUT_DIR / f"card-{pick.palette}.png"
    path.write_bytes(render(prompt, pick.palette))  # the ONLY write, and only after "keep"
    return f"Saved {path}"

if __name__ == "__main__":
    mcp.run(transport="streamable-http", host="127.0.0.1", port=int(sys.argv[1]))
