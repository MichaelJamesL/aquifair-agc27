import "./style.css";
import logo from "./logo.png";
import { still, tip } from "./lib.js";
import ideas from "./ideas.js";
import block from "./block.js";
import actual from "./actual.js";
import cut from "./cut.js";
import squeeze from "./squeeze.js";
import trucks from "./trucks.js";
import sieve from "./sieve.js";
import skyline from "./skyline.js";
import crowd from "./crowd.js";

const SCREENS = [
  ["ideas", "All ideas", ideas, ""],
  ["block", "1 Sinking block", block, "Would live in Overview and Pipes"],
  ["crowd", "2 Crowd", crowd, "Would be a new district page, linked from every module"],
  ["actual", "3 Actual size", actual, "Would live on the landing page"],
  ["cut", "4 Cut the city", cut, "Would live in Pipes"],
  ["trucks", "5 Tanker trucks", trucks, "Would live in Accounts"],
  ["skyline", "6 Priority skyline", skyline, "Would live in Pipes"],
  ["sieve", "7 Roof sieve", sieve, "Would live in Leads"],
  ["squeeze", "8 Squeeze the clay", squeeze, "Would live in Methods"],
];
document.getElementById("logo").src = logo;
const tabs = document.getElementById("tabs"), stage = document.getElementById("stage");
SCREENS.forEach(([id, name]) => {
  const b = document.createElement("button");
  b.textContent = name;
  b.onclick = () => (location.hash = id);
  tabs.append(b);
});
let stop, at = 0;
const show = () => {
  at = Math.max(0, SCREENS.findIndex(([id]) => "#" + id === location.hash));
  stop?.();
  tip();
  stage.replaceChildren();
  stage.scrollTop = 0;
  [...tabs.children].forEach((b, i) => b.setAttribute("aria-current", i === at));
  tabs.children[at].scrollIntoView({ block: "nearest", inline: "center", behavior: still ? "auto" : "smooth" });
  document.getElementById("where").textContent = SCREENS[at][3];
  stop = SCREENS[at][2](stage);
};
const step = (d) => (location.hash = SCREENS[(at + d + SCREENS.length) % SCREENS.length][0]);
document.getElementById("prev").onclick = () => step(-1);
document.getElementById("next").onclick = () => step(1);
addEventListener("hashchange", show);
addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea, [tabindex]")) return;
  if (e.key === "ArrowLeft") step(-1);
  if (e.key === "ArrowRight") step(1);
});
show();
