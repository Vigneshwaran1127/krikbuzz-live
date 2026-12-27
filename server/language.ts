// Small conditional neural language model. Running in a worker keeps both
// fitting and token sampling outside the HTTP/SQLite event loop. No files,
// remote weights, accounts, prompts or previous deliveries are inputs.
import { parentPort } from "node:worker_threads";
import type { Outcome } from "../shared/game.js";

// Original training examples. BAT and BOWL are copy tokens. The decoder
// predicts individual words, including the quantity and sentence ending.
export const corpus: Record<Outcome, string[]> = {
  0: [
    "BAT scores no run off BOWL .",
    "BOWL bowls a dot ball to BAT .",
    "BOWL delivers a dot ball to BAT !",
    "BAT gets no run against BOWL .",
  ],
  1: [
    "BAT scores one run off BOWL .",
    "BAT takes one run from BOWL .",
    "BAT gets one run against BOWL !",
    "BAT adds one run off BOWL .",
  ],
  2: [
    "BAT takes two runs off BOWL .",
    "BAT gets two runs from BOWL !",
    "BAT adds two runs against BOWL .",
    "BAT scores two runs against BOWL .",
  ],
  3: [
    "BAT gets three runs off BOWL !",
    "BAT takes three runs from BOWL .",
    "BAT scores three runs off BOWL .",
    "BAT adds three runs from BOWL !",
  ],
  4: [
    "BAT adds four runs off BOWL !",
    "BAT scores four runs against BOWL !",
    "BAT gets four runs from BOWL .",
    "BAT takes four runs off BOWL .",
  ],
  6: [
    "BAT scores six runs from BOWL !",
    "BAT adds six runs against BOWL !",
    "BAT gets six runs off BOWL !",
    "BAT takes six runs against BOWL .",
  ],
  W: [
    "BOWL bowls BAT !",
    "BOWL dismisses BAT bowled .",
    "BOWL bowls BAT .",
    "BOWL dismisses BAT bowled !",
  ],
  Wd: [
    "BOWL sends down a wide .",
    "BOWL bowls a wide .",
    "BOWL delivers a wide !",
    "BOWL sends down a wide !",
  ],
  Nb: [
    "BOWL bowls a no-ball !",
    "BOWL delivers a no-ball .",
    "BOWL sends down a no-ball .",
    "BOWL delivers a no-ball !",
  ],
};

function fit() {
  const labels = Object.keys(corpus);
  const tokens = [
    ...new Set(Object.values(corpus).flat().join(" ").split(" ")),
  ];
  const size = tokens.length;
  const start = size;
  const width = 24;
  // Fixed initialization and shuffle make the fitted model reproducible.
  let seed = 73;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const matrix = (rows: number) =>
    Array.from({ length: rows }, () =>
      Float64Array.from({ length: width }, () => random() * 0.4 - 0.2),
    );
  const input = matrix(labels.length + 2 * (size + 1));
  const output = matrix(size);
  const hidden = new Float64Array(width);
  const prob = new Float64Array(size);
  const gradient = new Float64Array(width);
  function predict(label: number, a: number, b: number) {
    const features = [
      input[label],
      input[labels.length + a],
      input[labels.length + size + 1 + b],
    ];
    for (let j = 0; j < width; j++)
      hidden[j] = Math.tanh(features[0][j] + features[1][j] + features[2][j]);
    let sum = 0;
    for (let i = 0; i < size; i++) {
      let logit = 0;
      for (let j = 0; j < width; j++) logit += output[i][j] * hidden[j];
      sum += prob[i] = Math.exp(logit);
    }
    for (let i = 0; i < size; i++) prob[i] /= sum;
    return features;
  }
  const samples: number[][] = [];
  for (const [key, examples] of Object.entries(corpus)) {
    for (const sentence of examples) {
      let a = start,
        b = start;
      for (const word of sentence.split(" ")) {
        const next = tokens.indexOf(word);
        samples.push([labels.indexOf(key), a, b, next]);
        a = b;
        b = next;
      }
    }
  }
  // Cross-entropy SGD over next-word predictions with teacher forcing.
  for (let epoch = 0; epoch < 140; epoch++) {
    const rate = 0.11 / (1 + epoch / 30);
    for (let k = samples.length - 1; k >= 0; k--) {
      const pick = Math.floor(random() * (k + 1));
      [samples[k], samples[pick]] = [samples[pick], samples[k]];
      const [label, a, b, next] = samples[k];
      const features = predict(label, a, b);
      gradient.fill(0);
      for (let i = 0; i < size; i++) {
        const delta = rate * ((i === next ? 1 : 0) - prob[i]);
        for (let j = 0; j < width; j++) {
          gradient[j] += delta * output[i][j];
          output[i][j] += delta * hidden[j];
        }
      }
      for (const feature of features)
        for (let j = 0; j < width; j++)
          feature[j] += gradient[j] * (1 - hidden[j] * hidden[j]);
    }
  }
  return (outcome: Outcome) => {
    const label = labels.indexOf(String(outcome));
    let a = start,
      b = start;
    const words: string[] = [];
    for (let step = 0; step < 11; step++) {
      predict(label, a, b);
      let threshold = Math.random(),
        i = 0;
      while (i < size - 1 && (threshold -= prob[i]) > 0) i++;
      if (tokens[i] === "." || tokens[i] === "!")
        return words.join(" ") + tokens[i];
      words.push(tokens[i]);
      a = b;
      b = i;
    }
    return "";
  };
}

if (parentPort) {
  const sample = fit();
  parentPort.on("message", (outcomes: Outcome[]) => {
    // Return several independent candidates. Only the parent can approve one.
    parentPort!.postMessage(
      outcomes.map((outcome) =>
        Array.from({ length: 24 }, () => sample(outcome)),
      ),
    );
  });
}
