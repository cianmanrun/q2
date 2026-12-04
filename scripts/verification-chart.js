(() => {
  // One successful holder proof from protocol/tests/local.py. Each row is a separate instruction.
  const units = [453784, 530976, 531097, 531000, 531048, 531037, 627647];
  const stages = ["setup", "row 1", "row 2", "row 3", "row 4", "row 5", "row 6"];
  const x = index => 48 + index * 69;
  const y = value => 174 - (value - 400000) * 0.00056;
  const ticks = [400000, 500000, 600000];
  const grid = ticks.map(value =>
    `<path d="M48 ${y(value)}H462" stroke="#555550" stroke-dasharray="2 4"/>
     <text x="39" y="${y(value) + 4}" text-anchor="end">${value / 1000}k</text>`
  ).join("");
  const points = units.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  const markers = units.map((value, index) =>
    `<g><title>${stages[index]}: ${value.toLocaleString("en-US")} compute units</title>
     <circle cx="${x(index)}" cy="${y(value)}" r="3.2" fill="#e4e3dd"/>
     <text x="${x(index)}" y="196" text-anchor="middle">${stages[index]}</text></g>`
  ).join("");
  document.getElementById("chart").innerHTML =
    `<title id="trace-title">ML-DSA-65 holder signature verification</title>
     <desc id="trace-desc">Compute units used by each of seven instructions in one successful local verification: ${units.join(", ")}.</desc>
     <g font-family="JetBrains Mono, monospace" font-size="13" fill="#b8b5ac">
       <text x="0" y="17" fill="#e4e3dd">ML-DSA-65 / holder signature</text>
       <text x="0" y="38">compute units per instruction</text>
       ${grid}
       <polyline points="${points}" fill="none" stroke="#c5c3bb" stroke-width="1.6"/>
       ${markers}
     </g>`;
})();
