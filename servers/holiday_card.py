"""holiday_card: a card maker that holds a real conversation (MCP elicitation, mcp 2.x Resolve/Elicit).

It asks scene, palette, weather and one form (message, sparkle, animate) together, and re-asks the form with a
hint when a value is out of range. It draws a draft and asks keep / tweak / cancel. A tweak asks which option,
then re-asks only that one. Only "keep" writes the final card.

A resolver asks ONE question and the SDK records the answer, so a loop cannot be a `while`. It is a chain:
every step is a resolver that depends on the step before it, and asks only if its answer is still missing.
The chain is built by a `for` loop of fixed length. That length is the cap, and it has a reason: an MCP client
stops a tool call after 10 rounds of questions (goose 1.63.0 and the Python SDK client both do), and the
chain below never needs more than 9.
"""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Annotated, Any, Literal

from mcp.server.elicitation import AcceptedElicitation, DeclinedElicitation, ElicitationResult
from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.resolve import Elicit, Resolve
from pydantic import BaseModel, Field, create_model

mcp = MCPServer("holiday-card")
HERE = Path(__file__).resolve().parent.parent       # the toolbox folder
RENDER = ["node", str(HERE / "renderer" / "render.mjs")]
DRAFTS = 3                                          # at most 3 drafts: the cap on the loop

# The renderer lists its own choices: {"scene": {"cabin": "A cabin in the woods", ...}, "palette": ...}
CHOICES = json.loads(subprocess.run(RENDER + ["--list"], capture_output=True, text=True, check=True).stdout)

def pick(kind: str):
    """A titled enum: `const` is the value the server gets, `title` is the label a person sees."""
    options = [{"const": k, "title": t} for k, t in CHOICES[kind].items()]
    return Field(title=kind.title(), description=f"Pick the {kind}", json_schema_extra={"oneOf": options})

# Every option of the card. form("scene") asks one; form("message", "sparkle", "animate") asks three at once.
# The limits are in the words, not in the schema: goose does not enforce limits, and a schema the client
# breaks fails the whole call with no field named. The server checks the limits itself (`problem`).
FIELDS = {
    "scene": (str, pick("scene")), "palette": (str, pick("palette")), "weather": (str, pick("weather")),
    "message": (str, Field(title="Message", description="Sign text, 40 characters at most")),
    "sparkle": (int, Field(40, title="Sparkle", description="0 to 100")),
    "animate": (bool, Field(False, title="Animate", description="Also make a 6 second loop (slower)")),
}

def form(*names: str) -> type[BaseModel]:
    return create_model("Form", **{n: FIELDS[n] for n in names})

class Verdict(BaseModel):
    verdict: Literal["keep", "tweak", "cancel"] = Field(description="What next?")

class Last(BaseModel):                  # the last draft cannot be tweaked
    verdict: Literal["keep", "cancel"] = Field(description="What next?")

class Which(BaseModel):
    which: Literal["scene", "palette", "weather", "message", "sparkle", "animate"] = Field(
        description="Change which option?")

class Card(BaseModel):
    """What the chain carries from step to step."""
    scene: str | None = None
    palette: str | None = None
    weather: str | None = None
    message: str | None = None
    sparkle: int = 40
    animate: bool = False
    verdict: str | None = None      # the last keep / tweak / cancel answer
    pending: str | None = None      # the option a tweak is changing
    hint: str = ""                  # why the last answer was refused

def problem(card: Card) -> str:
    """The limits goose does not enforce. The text names each option and its limit."""
    n, found = len(card.message or ""), []
    if n > 40:
        found.append(f"Message is {n} characters; the sign fits 40.")
    if not 0 <= card.sparkle <= 100:
        found.append(f"Sparkle is {card.sparkle}; it must be 0 to 100.")
    return " ".join(found + ["Try again."]) if found else ""

def summary(card: Card) -> str:
    return (f'{card.scene}, {card.palette}, {card.weather}, "{card.message}", '
            f"sparkle {card.sparkle}, animate {'yes' if card.animate else 'no'}")

def render(card: Card, draft: bool) -> list[str]:
    """Run the renderer; return the picture and video paths. Drafts go in drafts/, only a kept card in out/."""
    name = f"{card.scene}-{card.palette}-{card.weather}"
    out = HERE / "out" / name
    if draft:
        out = HERE / "drafts" / hashlib.sha1(summary(card).encode()).hexdigest()[:6]
    # With animate = yes a draft is the full render with its loop, so the second pane can play it (slower).
    shown = "loop.gif" if card.animate else "still.png"
    if not (draft and (out / shown).exists()):          # resolvers re-run on every round: draw a draft once
        cmd = RENDER + ["--scene", card.scene, "--palette", card.palette, "--weather", card.weather,
                        "--message", card.message, "--sparkle", str(card.sparkle), "--out", str(out)]
        cmd += ["--animate"] if card.animate else (["--draft"] if draft else [])
        done = subprocess.run(cmd, capture_output=True, text=True)
        if done.returncode:
            raise RuntimeError(done.stderr.strip())
    if draft:                                           # show.sh watches latest.png and latest.gif ("See the card")
        shutil.copy(out / shown, HERE / "drafts" / ("latest" + Path(shown).suffix))
    return [p.relative_to(HERE).as_posix() for p in sorted(out.glob("*")) if p.suffix in (".png", ".mp4", ".gif")]

def apply(card: Card, data: BaseModel) -> Card:
    """Take an answer. If it breaks a limit, keep the old card and record why."""
    new = card.model_copy(update=data.model_dump())
    bad = problem(new)
    return card.model_copy(update={"hint": bad}) if bad else new.model_copy(update={"hint": ""})

def ended(where: str, ans: ElicitationResult[Any]) -> str | None:
    """One line for a decline or a cancel. None means the user accepted."""
    if isinstance(ans, DeclinedElicitation):
        return f"Declined at {where}. Nothing was written."
    if isinstance(ans, AcceptedElicitation):
        return None
    return f"Cancelled at {where}. Nothing was written."

# Asks 1-4. They do not depend on each other, so the SDK sends all four in ONE round, and goose shows them one
# after another in the order of the resolver names (sorted), not the order written here. So the names carry numbers.
# Scene, palette and weather are ONE-field forms: goose shows a pick list.
def ask_1_scene() -> Elicit[Any]:   return Elicit("Pick a scene", form("scene"))
def ask_2_palette() -> Elicit[Any]: return Elicit("Pick a palette", form("palette"))
def ask_3_weather() -> Elicit[Any]: return Elicit("Pick the weather", form("weather"))
def ask_4_sign() -> Elicit[Any]:    return Elicit("Sign text, sparkle and motion", form("message", "sparkle", "animate"))

Answer = ElicitationResult[Any]
def start(scene: Annotated[Answer, Resolve(ask_1_scene)], palette: Annotated[Answer, Resolve(ask_2_palette)],
          weather: Annotated[Answer, Resolve(ask_3_weather)], sign: Annotated[Answer, Resolve(ask_4_sign)]) -> Card | str:
    card = Card()
    for where, ans in {"scene": scene, "palette": palette, "weather": weather, "form": sign}.items():
        if line := ended(where, ans):                   # accept, decline and cancel are each handled here
            return line
        card = apply(card, ans.data)
    return card

# One step = two resolvers. `asker` asks (or passes the card on). `folder` turns the answer into the next Card.
def step(prev, ask, fold):
    where = ask.__name__.removeprefix("ask_")

    def asker(card: Annotated[Any, Resolve(prev)]):
        # ask(card) is an Elicit, or None when this step has nothing to ask. A str means an earlier step ended the run.
        return (ask(card) or card) if isinstance(card, Card) else card

    def folder(card: Annotated[Any, Resolve(prev)], ans: Annotated[Answer, Resolve(asker)]):
        if not isinstance(card, Card):
            return card                                 # the run already ended: pass its one line along
        if isinstance(ans, AcceptedElicitation) and isinstance(ans.data, Card):
            return card                                 # nothing was asked here
        return ended(where, ans) or fold(card, ans.data)
    return folder

# Ask 5: the form again, only when the first answer was refused. The hint is the question.
def ask_retry(c):
    if c.message is None:
        return Elicit(c.hint, form("message", "sparkle", "animate"))

# Ask 6: draw a draft, say what was drawn, ask keep / tweak / cancel. The last draft only offers keep / cancel.
def draw(c, schema, ending):
    if c.message is not None and c.verdict is None:
        return Elicit(f"Draft drawn: {summary(c)}.\nPreview: {render(c, True)[0]}\n{ending}", schema)

def ask_verdict(c):      return draw(c, Verdict, "Keep, tweak or cancel?")
def ask_last_verdict(c): return draw(c, Last, "That was the last draft. Keep or cancel?")

# Asks 7-8: after "tweak", ask which option, then re-ask only that one. A refused value is asked again next round.
def ask_which(c):
    if c.verdict == "tweak" and not c.pending:
        return Elicit("Which option do you want to change?", Which)

def ask_value(c):
    if c.pending:
        return Elicit(c.hint or f"New {c.pending}?", form(c.pending))

def fold_verdict(c, d): return c.model_copy(update={"verdict": d.verdict})
def fold_which(c, d):   return c.model_copy(update={"pending": d.which})
def fold_value(c, d):
    new = apply(c, d)                                   # refused: `pending` stays, so the next round asks again
    return new if new.hint else new.model_copy(update={"pending": None, "verdict": None})  # accepted: fresh draft

chain = start
for i in range(DRAFTS):
    last = i == DRAFTS - 1
    chain = step(chain, ask_retry, apply)
    chain = step(chain, ask_last_verdict if last else ask_verdict, fold_verdict)
    if not last:
        chain = step(step(chain, ask_which, fold_which), ask_value, fold_value)

@mcp.tool()
def make_holiday_card(card: Annotated[Card | str, Resolve(chain)]) -> str:
    """Make a holiday card. Asks scene, palette, weather and text, shows a draft, writes only after keep."""
    if isinstance(card, str):
        return card                                     # declined or cancelled at an ask
    if card.verdict == "cancel":
        return "Cancelled. Nothing was written."
    if card.verdict != "keep":
        return f"Stopped after {DRAFTS} drafts without a keep. Nothing was written."
    return "Saved " + ", ".join(render(card, False))     # the ONLY final write, and only after "keep"

if __name__ == "__main__":
    mcp.run(transport="streamable-http", host="127.0.0.1", port=int(sys.argv[1]))
