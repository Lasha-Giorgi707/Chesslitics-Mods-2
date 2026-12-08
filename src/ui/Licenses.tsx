import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { MAIA_LICENSE_URL, MAIA_MODEL_URL } from '../engine/maia/workerRunner';
import { ENGINE_LICENSE_URL, ENGINE_URL } from '../engine/workerTransport';

function useText(url: string): string {
  const [text, setText] = useState<string>('Loading…');
  useEffect(() => {
    fetch(url)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setText)
      .catch(() => setText(`Could not load the license text. It is served at ${url}.`));
  }, [url]);
  return text;
}

export function Licenses() {
  const gpl = useText(ENGINE_LICENSE_URL);
  const mit = useText(MAIA_LICENSE_URL);
  return (
    <main className="licenses">
      <Link className="back" to="/">
        ← Home
      </Link>
      <h1>Licenses</h1>

      <section>
        <h2>Maia-2</h2>
        <p>
          The bots in “Chess, but there’s inflation” and “Chess, but it’s No Nut November” are <strong>Maia-2</strong> by the
          University of Toronto CSSLab: a neural network trained on human Lichess games that plays the moves people of a given rating
          actually play. It runs entirely in your browser. Maia-2 is released under the MIT License, Copyright (c) 2024 CSSLab.
        </p>
        <ul>
          <li>
            Maia-2 source code and model: <a href="https://github.com/CSSLab/maia2">github.com/CSSLab/maia2</a> · paper:{' '}
            <a href="https://arxiv.org/abs/2409.20553">Maia-2: A Unified Model for Human-AI Alignment in Chess</a> (NeurIPS 2024)
          </li>
          <li>
            The blitz model was converted to ONNX and compressed for the browser; no weights were retrained. The model file is served
            from <a href={MAIA_MODEL_URL}>/engine/maia2/</a>.
          </li>
          <li>
            Runs on <a href="https://github.com/microsoft/onnxruntime">ONNX Runtime Web</a> (MIT License).
          </li>
        </ul>
        <pre className="license-text">{mit}</pre>
      </section>

      <section>
        <h2>Stockfish 19</h2>
        <p>
          <strong>Stockfish 19</strong> (lite, single-threaded WebAssembly build) is the opponent in “Chess, but Verity helps me”. It is
          licensed under the GNU General Public License v3.
        </p>
        <ul>
          <li>
            Stockfish source code: <a href="https://github.com/official-stockfish/Stockfish">github.com/official-stockfish/Stockfish</a>
          </li>
          <li>
            Stockfish.js (WebAssembly port by Nathan Rugg) source code:{' '}
            <a href="https://github.com/nmrugg/stockfish.js">github.com/nmrugg/stockfish.js</a> (npm package <code>stockfish</code> v19.0.1)
          </li>
          <li>
            The unmodified engine files are served from <a href={ENGINE_URL}>/engine/</a>.
          </li>
        </ul>
      </section>

      <section>
        <h2>chess.js</h2>
        <p>
          Move generation and rules use <a href="https://github.com/jhlywa/chess.js">chess.js</a> (BSD 2-Clause License), Copyright (c) Jeff
          Hlywa.
        </p>
      </section>

      <section>
        <h2>Fonts</h2>
        <p>Nunito, SIL Open Font License 1.1.</p>
      </section>

      <section>
        <h2>GNU General Public License v3</h2>
        <pre className="license-text">{gpl}</pre>
      </section>
    </main>
  );
}
