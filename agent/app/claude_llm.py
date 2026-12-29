"""LLM_PROVIDER=claude: the same orchestrator, specialists and tools, run by the Claude Agent SDK on a Claude
subscription instead of Bedrock. For a private deployment only. Built-in shell and file tools stay off."""
import asyncio
import contextvars
import json
import tempfile
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field

from claude_agent_sdk import ClaudeAgentOptions, ResultMessage, create_sdk_mcp_server, query, tool

from . import config, trace

SERVER = "app"
MAX_TURNS = 12


class AiLimitReached(RuntimeError):
    """The Claude plan is used up for now. Asking again at once cannot help."""


def enabled() -> bool:
    return config.env("LLM_PROVIDER") == "claude"


def _wrap(strands_tool):
    spec = strands_tool.tool_spec

    @tool(spec["name"], spec["description"], spec["inputSchema"]["json"])
    async def call(args):
        result = await asyncio.to_thread(strands_tool, **args)
        text = result if isinstance(result, str) else json.dumps(result, default=str)
        return {"content": [{"type": "text", "text": text}]}

    return call


async def _run(model: str, system: str, tools: list, prompt: str) -> ResultMessage:
    options = ClaudeAgentOptions(
        model=model,
        system_prompt=system,
        tools=[],
        mcp_servers={SERVER: create_sdk_mcp_server(SERVER, tools=[_wrap(t) for t in tools])},
        allowed_tools=[f"mcp__{SERVER}__{t.tool_spec['name']}" for t in tools],
        strict_mcp_config=True,
        setting_sources=[],
        permission_mode="dontAsk",
        max_turns=MAX_TURNS,
        # Short answers from tool results: long reasoning only adds waiting time
        effort="low",
        cwd=tempfile.gettempdir(),
    )
    result = None
    async for message in query(prompt=prompt, options=options):
        if isinstance(message, ResultMessage):
            result = message
    return checked(result)


def checked(result: ResultMessage | None) -> ResultMessage:
    if result is not None and result.is_error and result.api_error_status == 429:
        raise AiLimitReached(result.result)
    if result is None or result.is_error:
        raise RuntimeError(f"Claude gave no answer: {getattr(result, 'subtype', 'no result')}")
    return result


def run(model: str, system: str, tools: list, prompt: str) -> str:
    """One model run with its tool loop. Runs in its own thread so that a tool may start another run; the
    request's context (trace and actor) is carried into it."""
    context = contextvars.copy_context()
    with ThreadPoolExecutor(max_workers=1) as pool:
        result = pool.submit(context.run, asyncio.run, _run(model, system, tools, prompt)).result()

    current = trace.current_or_none()
    if current is not None:
        actor = trace.current_actor()
        usage = result.usage or {}
        call = {"actor": actor, "modelId": model, "awsRequestId": None,
                "inputTokens": usage.get("input_tokens"), "outputTokens": usage.get("output_tokens")}
        current.model_calls.append(call)
        current.log("orchestrator_call" if actor == "orchestrator" else "subagent_call", actor,
                    modelId=model, inputTokens=call["inputTokens"], outputTokens=call["outputTokens"],
                    promptSha256=trace.sha256({"system": system, "prompt": prompt}),
                    replySha256=trace.sha256(result.result or ""))
    return (result.result or "").strip()


@dataclass
class Chat:
    """The orchestrator's conversation: earlier turns are sent with each message, so a corrective retry sees
    the reply it is correcting."""
    model: str
    system: str
    tools: list
    turns: list = field(default_factory=list)

    def ask(self, text: str) -> str:
        earlier = "\n".join(f"{role}: {said}" for role, said in self.turns)
        prompt = f"Conversation so far:\n{earlier}\n\nNew message:\n{text}" if earlier else text
        reply = run(self.model, self.system, self.tools, prompt)
        self.turns += [("user", text), ("assistant", reply)]
        return reply
