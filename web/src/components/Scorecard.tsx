import type { InningsCard } from '../../../shared/types.ts';
import { formatOvers } from '../../../shared/reducer.ts';

export function Scorecard({ innings }: { innings: InningsCard[] }) {
  return (
    <div className="space-y-6 px-4 py-4 lg:px-0">
      {innings.toReversed().map((card) => (
        <Innings key={card.innings} card={card} />
      ))}
    </div>
  );
}

const cell = 'py-1.5 pl-2 text-right tabular-nums';

function Innings({ card }: { card: InningsCard }) {
  const { wide, noball, bye, legbye } = card.extras;
  return (
    <section>
      <h3 className="flex justify-between font-board text-2xl font-semibold">
        <span>{card.battingTeam}</span>
        <span className="tabular-nums">
          {card.runs}/{card.wickets} <span className="text-dim">({formatOvers(card.legalBalls)})</span>
        </span>
      </h3>

      <table className="mt-2 w-full text-sm">
        <caption className="sr-only">Batting, {card.battingTeam}</caption>
        <thead className="text-dim">
          <tr>
            <th scope="col" className="text-left font-normal">Batter</th>
            {['R', 'B', '4s', '6s', 'SR'].map((h) => (
              <th key={h} scope="col" className={`${cell} font-normal`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {card.batters.map((b) => (
            <tr key={b.name} className="border-t border-line">
              <th scope="row" className="py-1.5 text-left font-normal">
                {b.name}
                <span className="block text-xs text-dim">{b.out ? howOut(b.out) : 'not out'}</span>
              </th>
              <td className={`${cell} font-semibold`}>{b.runs}</td>
              <td className={cell}>{b.balls}</td>
              <td className={cell}>{b.fours}</td>
              <td className={cell}>{b.sixes}</td>
              <td className={cell}>{b.strikeRate.toFixed(1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-sm text-dim">
        Extras {wide + noball + bye + legbye} (wd {wide}, nb {noball}, b {bye}, lb {legbye})
      </p>

      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Bowling against {card.battingTeam}</caption>
        <thead className="text-dim">
          <tr>
            <th scope="col" className="text-left font-normal">Bowler</th>
            {['O', 'R', 'W', 'Econ'].map((h) => (
              <th key={h} scope="col" className={`${cell} font-normal`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {card.bowlers.map((b) => (
            <tr key={b.name} className="border-t border-line">
              <th scope="row" className="py-1.5 text-left font-normal">{b.name}</th>
              <td className={cell}>{b.overs}</td>
              <td className={cell}>{b.runs}</td>
              <td className={`${cell} font-semibold`}>{b.wickets}</td>
              <td className={cell}>{b.economy.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function howOut({ kind, bowler }: { kind: string; bowler: string }): string {
  return kind === 'run out' ? 'run out' : `${kind}, bowler ${bowler}`;
}
