// Overview: every idea with who it helps, what it adds to today's app and what it would take to build.
import { el } from "./lib.js";
import block from "./thumbs/block.jpg";
import actual from "./thumbs/actual.jpg";
import cut from "./thumbs/cut.jpg";
import squeeze from "./thumbs/squeeze.jpg";
import trucks from "./thumbs/trucks.jpg";
import sieve from "./thumbs/sieve.jpg";
import skyline from "./thumbs/skyline.jpg";
import crowd from "./thumbs/crowd.jpg";

const IDEAS = [
  ["block", block, "1. Sinking block", "The city as a block of ground. Play eleven years of sinking, cut it open from the sea, or pull the layers apart to compare the stain with the clay.", "Planner, public", "Sinking over time and clay depth, on one map", "Larger. Needs a 200 m grid from the API and a 3D layer.", 1],
  ["crowd", crowd, "2. Crowd on sinking ground", "Residents as dots, standing on ground that has dropped. Pick a district and a job, and the brief changes to what that person has to decide.", "All four roles", "Who is exposed, who has no pipes, and a next step per role", "Small. All but the radar medians are in the seed files.", 1],
  ["actual", actual, "3. Actual size", "One year of sinking drawn at true size on the reader's own screen, next to a bank card. Then the total since the year they moved in.", "Public, council", "A number people can feel without reading a chart", "Small. One value per district.", 1],
  ["cut", cut, "4. Cut the city", "Drag a line over the map and read the ground, the clay and three periods of sinking below it.", "Planner, public works", "Clay depth and slowdown at any point on a route", "Medium. Needs the same 200 m grid.", 0],
  ["trucks", trucks, "5. Tanker trucks", "Declared and estimated pumping as trucks passing at their real pace, with a slider for the tax that declaring more would bring.", "Regulator, council", "Extra tax set against what was actually collected", "Small. Uses numbers the API already serves.", 0],
  ["skyline", skyline, "6. Priority skyline", "The 22 pipe blocks as towers. The colours show why a block ranks high, and a budget slider shows how much demand the first few blocks cover.", "Planner", "The reason behind each rank, and coverage per budget", "Medium. Same API as today's Pipes page.", 0],
  ["sieve", sieve, "7. Roof sieve", "507 new roofs fall through the filters until 20 are left. Every roof that stops shows why.", "Inspector, public", "65 roofs of unknown use that still deserve a check", "Small. Uses the existing leads data.", 0],
  ["squeeze", squeeze, "8. Squeeze the clay", "Lower the water level and watch the clay close and the house drop. Let the water back and the ground stays down.", "Public, council", "Why pumping causes sinking, with six real wells", "Small. Static content.", 0],
];

export default function mount(root) {
  root.append(el(`<div class="ideas"><div class="intro"><h1>Eight ways to show what is happening under Semarang</h1>
    <p>Each one works, so open it and play with it. They run on the project's real data. The three marked as my pick would change the app the most for people who are not specialists.</p></div>
    ${IDEAS.map(([id, img, name, what, who, adds, work, pick]) => `<a class="idea" href="#${id}"><img src="${img}" alt="Screenshot of ${name.slice(3)}"><div><h2>${name}${pick ? '<span class="pick">My pick</span>' : ""}</h2><p>${what}</p></div>
      <dl><dt>For</dt><dd>${who}</dd><dt>New info</dt><dd>${adds}</dd><dt>To build</dt><dd>${work}</dd></dl></a>`).join("")}</div>`));
}
