"""One daily cap on assistant messages, shared by every visitor: the public demo spends the owner's AI plan.
The count is one item per UTC day in the profile table, so a restart does not hand out a second allowance.
Off when CHAT_DAILY_LIMIT is not set."""
from datetime import datetime, timezone

from . import action_log, config

_table = None


def table():
    global _table
    if _table is None:
        _table = action_log.resource().Table(config.env("PROFILE_TABLE", "profile_config"))
    return _table


def take() -> bool:
    """Counts one message. False when today's allowance is used up. Raises when the count cannot be kept."""
    limit = config.env("CHAT_DAILY_LIMIT")
    if not limit:
        return True
    day = datetime.now(timezone.utc).date().isoformat()
    try:
        table().update_item(
            Key={"userId": f"agent-usage#{day}"},
            UpdateExpression="ADD used :one",
            ConditionExpression="attribute_not_exists(used) OR used < :limit",
            ExpressionAttributeValues={":one": 1, ":limit": int(limit)},
        )
        return True
    except Exception as exc:
        if getattr(exc, "response", {}).get("Error", {}).get("Code") == "ConditionalCheckFailedException":
            return False
        raise
