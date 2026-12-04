(() => {
  // Compute units for a single successful holder proof in protocol/tests/local.py.
  const units = [453784, 530976, 531097, 531000, 531048, 531037, 627647];
  const chart = document.getElementById("chart");
  const format = value => value.toLocaleString("en-US");
  const steps = units.map((value, index) => {
    const label = index === 0 ? "Setup" : "Row " + index;
    return `<button type="button" class="trace-step" aria-label="${label}, ${format(value)} compute units"
      aria-pressed="false" style="--fill:${value / 700000 * 100}%"><span>${label}</span></button>`;
  }).join("");
  const guides = [0, 200000, 400000, 600000].map(value =>
    `<div class="trace-guide" aria-hidden="true" style="bottom:${value / 700000 * 100}%"><span class="trace-axis">${value ? value / 1000 + "k" : "0"}</span></div>`
  ).join("");
  chart.innerHTML = `<p class="trace-unit">Compute units per instruction</p>
    <div class="trace-plot">${guides}<div class="trace-bars" role="group" aria-label="Verification steps">${steps}</div></div>
    <div class="trace-detail"><b></b><span class="trace-value"></span><p></p></div>`;
  const buttons = [...chart.querySelectorAll(".trace-step")];
  function select(index) {
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(index === i)));
    chart.querySelector(".trace-detail b").textContent = index === 0 ? "Signature setup" :
      index === 6 ? "Final challenge check" : "Matrix row " + index;
    chart.querySelector(".trace-value").textContent = format(units[index]) + " CU";
    chart.querySelector(".trace-detail p").textContent = index === 0 ?
      "The verifier checks the signature encoding and prepares the challenge and response." :
      index === 6 ? "The verifier finishes the sixth row and compares the reconstructed challenge with the signed challenge." :
      "The verifier reconstructs row " + index + " of the six-row matrix for this signature.";
  }
  buttons.forEach((button, i) => {
    button.addEventListener("click", () => select(i));
    button.addEventListener("focus", () => select(i));
    button.addEventListener("pointerenter", event => { if (event.pointerType === "mouse") select(i); });
  });
  select(6);
})();
