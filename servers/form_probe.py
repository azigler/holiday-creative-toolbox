"""form_probe: ONE rich elicitation form, to see what a client does with each field type.

Fields: a titled enum (oneOf const/title), a plain enum, a string with maxLength,
an integer with minimum/maximum/default, and a boolean with a default.
Then a second, chained ask (keep / tweak / cancel). The tool reports exactly what the
server received for accept, decline and cancel.
"""

import json
import sys
from typing import Annotated, Literal

from mcp.server.elicitation import AcceptedElicitation, ElicitationResult
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.resolve import Elicit, Resolve
from pydantic import BaseModel, Field

mcp = MCPServer("form-probe")

SCENES = [  # a titled enum: the value the server gets (const) and the label a person sees (title)
    {"const": "cabin", "title": "Snowy cabin at dusk"},
    {"const": "forest", "title": "Pine forest, first snow"},
    {"const": "market", "title": "Lantern-lit night market"},
]


class Form(BaseModel):
    scene: str = Field(
        title="Scene",
        description="Pick the scene",
        json_schema_extra={"oneOf": SCENES},
    )
    palette: Literal["cozy", "frosty", "neon"] = Field(
        title="Palette", description="Card palette"
    )
    message: str = Field(
        title="Message",
        description="Greeting text (40 characters at most)",
        max_length=40,
    )
    sparkle: int = Field(
        60,
        title="Sparkle",
        description="How much sparkle, 0 to 100",
        ge=0,
        le=100,
    )
    animate: bool = Field(
        True, title="Animate", description="Add a little motion"
    )


class Next(BaseModel):
    next: Literal["keep", "tweak", "cancel"] = Field(description="What next?")


def ask_form() -> Elicit[Form]:
    return Elicit("Design your card", Form)


# Ask 2 is chained: it takes the outcome of ask 1 and asks only if the form was accepted.
def ask_next(
    form: Annotated[ElicitationResult[Form], Resolve(ask_form)],
) -> Elicit[Next] | str:
    if isinstance(form, AcceptedElicitation):
        return Elicit(
            f"Got it: {form.data.message!r}. Keep, tweak or cancel?", Next
        )
    return "not asked"


@mcp.tool()
def design(
    form: Annotated[ElicitationResult[Form], Resolve(ask_form)],
    nxt: Annotated[ElicitationResult[Next], Resolve(ask_next)],
) -> str:
    """Show one rich form, then a keep/tweak/cancel question; report what the server received."""
    seen = {"form": form.model_dump(), "next": nxt.model_dump()}
    print("RECEIVED", json.dumps(seen), file=sys.stderr, flush=True)
    return "server received: " + json.dumps(seen)


# A second form: the other field types the elicitation spec allows, to see which ones a client refuses.
class More(BaseModel):
    legacy: Literal["red", "green"] = Field(
        title="Legacy titled enum", description="enum + enumNames",
        json_schema_extra={"enumNames": ["Holly red", "Pine green"]},
    )
    ratio: float = Field(0.5, title="Ratio", description="A number from 0 to 1", ge=0, le=1)
    email: str = Field(
        title="Email", description="Format email", json_schema_extra={"format": "email"}
    )
    day: str = Field(
        title="Day", description="Format date", json_schema_extra={"format": "date"}
    )


def ask_more() -> Elicit[More]:
    return Elicit("Other field types", More)


@mcp.tool()
def more(
    form: Annotated[ElicitationResult[More], Resolve(ask_more)],
) -> str:
    """Show a form with the other spec field types; report what the server received."""
    print("RECEIVED_MORE", json.dumps(form.model_dump()), file=sys.stderr, flush=True)
    return "server received: " + json.dumps(form.model_dump())


class Multi(BaseModel):
    tags: list[Literal["snow", "stars", "bells"]] = Field(
        title="Tags", description="Multi-select (array of enum)", min_length=1, max_length=2
    )


def ask_multi() -> Elicit[Multi]:
    return Elicit("Pick some tags", Multi)


@mcp.tool()
def multi(
    form: Annotated[ElicitationResult[Multi], Resolve(ask_multi)],
) -> str:
    """Show a one-field multi-select form; report what the server received."""
    print("RECEIVED_MULTI", json.dumps(form.model_dump()), file=sys.stderr, flush=True)
    return "server received: " + json.dumps(form.model_dump())


if __name__ == "__main__":
    mcp.run(
        transport="streamable-http", host="127.0.0.1", port=int(sys.argv[1])
    )
