import assert from "node:assert/strict";
import type { Ball } from "../shared/game.js";

// Independent of the runtime grammar. Derive the expected claim from the
// committed scoring fields and check the rendered names and their roles.
export function checkClaim(ball: Ball) {
  assert.equal(ball.commentaryStatus, "ai");
  assert.equal(ball.commentarySource, "local-neural");
  const text = ball.commentary
    .replace(ball.batsman, "BAT")
    .replace(ball.bowler, "BOWL");
  assert.match(text, /^[a-zA-Z -]+[.!]$/);
  const words = text.slice(0, -1).split(" ");
  if (ball.extras) {
    assert.equal(ball.isLegal, false);
    assert.equal(ball.runs, 1);
    assert.equal(ball.batterRuns, 0);
    assert.equal(ball.isWicket, false);
    const extra = ball.outcome === "Wd" ? "wide" : "no-ball";
    assert.equal(ball.extrasType, extra);
    assert.equal(words[0], "BOWL");
    assert.deepEqual(words.slice(-2), ["a", extra]);
    assert.ok(
      ["delivers", "sends down", "bowls"].includes(
        words.slice(1, -2).join(" "),
      ),
    );
  } else if (ball.isWicket) {
    assert.equal(ball.wicketType, "bowled");
    assert.equal(ball.runs, 0);
    assert.ok(
      ["BOWL bowls BAT", "BOWL dismisses BAT bowled"].includes(words.join(" ")),
    );
  } else if (ball.batterRuns === 0) {
    assert.equal(ball.runs, 0);
    if (words[0] === "BOWL") {
      assert.ok(["bowls", "delivers"].includes(words[1]));
      assert.deepEqual(words.slice(2), ["a", "dot", "ball", "to", "BAT"]);
    } else {
      assert.deepEqual(words.slice(2, 4), ["no", "run"]);
      assert.ok(["gets", "scores"].includes(words[1]));
      assert.ok(["against", "off"].includes(words[4]));
      assert.deepEqual([words.length, words[0], words[5]], [6, "BAT", "BOWL"]);
    }
  } else {
    assert.equal(ball.runs, ball.batterRuns);
    assert.deepEqual([words.length, words[0], words[5]], [6, "BAT", "BOWL"]);
    assert.ok(["scores", "gets", "takes", "adds"].includes(words[1]));
    assert.equal(
      words[2],
      ["", "one", "two", "three", "four", "", "six"][ball.batterRuns],
    );
    assert.equal(words[3], ball.batterRuns === 1 ? "run" : "runs");
    assert.ok(["off", "against", "from"].includes(words[4]));
  }
  return words.join(" ");
}
