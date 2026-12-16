"""JavaScript studio builds that run in the sandboxed preview."""
from __future__ import annotations

from .schema import Lesson, contains
from .studio_common import JS_BLANK, JS_SCAFFOLD, lesson as _l

LESSONS: list[Lesson] = [
    _l(
        id="studio-js-dom",
        title="Render a list from data",
        concept="DOM selection, createElement, textContent",
        level="beginner",
        language="javascript",
        track="foundations",
        rank="explorer",
        preview="js",
        preview_html=JS_SCAFFOLD,
        minutes=12,
        project="Lesson list",
        skills=["javascript", "dom"],
        teach=[
            "The DOM is the page as objects. document.querySelector(\"#app\") finds the element with id app.",
            "createElement makes a new element that is not on the page until you append it.",
            "textContent sets text safely. It does not parse HTML, so user data cannot inject tags.",
        ],
        example='const p = document.createElement("p");\np.textContent = "Hello";\ndocument.body.appendChild(p);',
        build="Render the three lesson names as a list inside #app. Build each item with createElement and textContent, then append it.",
        starter='const lessons = ["HTML structure", "CSS layout", "JavaScript state"];\n\n// Render the list into #app below\n',
        checks=[
            contains("document.querySelector", "Select the app container with document.querySelector."),
            contains("createElement(", "Create elements instead of writing innerHTML strings."),
            contains("textContent", "Set the visible text with textContent."),
            contains("forEach(", "Loop over the lesson names with forEach."),
            contains("appendChild(", "Attach the list to the page."),
        ],
        hints=[
            "Find #app and create a ul element.",
            "For each name, create an li, set textContent, and append it to the ul.",
            "Append the ul to the app container last.",
        ],
        challenge="Rebuild the list from memory, then add a fourth item from a variable.",
        challenge_starter=JS_BLANK,
        solution="""const lessons = ["HTML structure", "CSS layout", "JavaScript state"];
const app = document.querySelector("#app");
const list = document.createElement("ul");
lessons.forEach(function (name) {
  const item = document.createElement("li");
  item.textContent = name;
  list.appendChild(item);
});
app.appendChild(list);""",
        tags=["studio", "javascript", "dom"],
    ),
    _l(
        id="studio-js-events",
        title="Build a counter that reacts",
        concept="Events, state, conditionals",
        level="beginner",
        language="javascript",
        track="foundations",
        rank="apprentice",
        preview="js",
        preview_html=JS_SCAFFOLD,
        minutes=14,
        project="Tap counter",
        skills=["javascript", "events", "state"],
        teach=[
            "An event listener runs a function when something happens: button.addEventListener(\"click\", handler).",
            "State is a value that survives between events. let count = 0 lives outside the handler.",
            "Update the screen from state after every change, so the DOM never disagrees with the data.",
        ],
        example='let count = 0;\nbutton.addEventListener("click", function () { count += 1; });',
        build="Build a button that counts clicks and shows the total. At five clicks, show a different message. Keep the count in a variable outside the handler.",
        starter='let count = 0;\nconst app = document.querySelector("#app");\n\n// Build the button, output, and click handler below\n',
        checks=[
            contains("let count", "Keep the count in a variable."),
            contains('addEventListener("click"', "Listen for click events."),
            contains("textContent", "Update the output with textContent."),
            contains("if (", "Use a conditional for the five-click message."),
            contains("+=", "Increase the count with +=."),
        ],
        hints=[
            "Put a button and a p inside #app, each with an id.",
            "Read both with querySelector, then attach the click listener to the button.",
            "Inside the handler, increment count, then set output.textContent.",
        ],
        challenge="Rebuild the counter from memory, then add a reset button without duplicating the render logic.",
        challenge_starter=JS_BLANK,
        solution="""let count = 0;
const app = document.querySelector("#app");
app.innerHTML = '<button id="bump">Add one</button><p id="count">0 taps</p>';
const button = document.querySelector("#bump");
const output = document.querySelector("#count");
button.addEventListener("click", function () {
  count += 1;
  if (count >= 5) {
    output.textContent = count + " taps - nice streak";
  } else {
    output.textContent = count + " taps";
  }
});""",
        tags=["studio", "javascript", "events"],
    ),
    _l(
        id="studio-js-state",
        title="Build a task list with state",
        concept="State object, render function, event handling",
        level="intermediate",
        language="javascript",
        track="builder",
        rank="builder",
        preview="js",
        preview_html=JS_SCAFFOLD,
        minutes=20,
        project="Task list",
        skills=["javascript", "state", "rendering"],
        teach=[
            "Keep one state object. The DOM is a projection of it, never the source of truth.",
            "A render function clears the container and rebuilds it from state. Call it after every change.",
            "Re-attach listeners after a re-render, or use one listener on a stable parent and read event.target.",
        ],
        example='const state = { items: [] };\nfunction render() { /* rebuild from state */ }',
        build="Build a task list. An Add button appends a task to state, then render() rebuilds the list. Each task must carry its index in a data attribute.",
        starter='const state = { items: [] };\nconst app = document.querySelector("#app");\n\nfunction render() {\n  // rebuild the interface from state\n}\n\nrender();\n',
        checks=[
            contains("const state", "Keep the tasks in a state object."),
            contains("function render(", "Write a render function."),
            contains("push(", "Add tasks with push."),
            contains("forEach(", "Render the tasks with forEach."),
            contains("dataset", "Store each task index in a data attribute."),
            contains('addEventListener("click"', "Handle the Add button click."),
        ],
        hints=[
            "Inside render, set app.innerHTML to the button and an empty ul.",
            "Loop state.items, create an li per item, set textContent and dataset.index, then append.",
            "After pushing a new task, call render() again.",
        ],
        challenge="Rebuild the list from memory, then add a remove action that uses the data index.",
        challenge_starter=JS_BLANK,
        solution="""const state = { items: [] };
const app = document.querySelector("#app");
function render() {
  app.innerHTML = '<button id="add">Add task</button><ul id="list"></ul>';
  const list = document.querySelector("#list");
  state.items.forEach(function (item, index) {
    const li = document.createElement("li");
    li.textContent = item;
    li.dataset.index = index;
    list.appendChild(li);
  });
  document.querySelector("#add").addEventListener("click", function () {
    state.items.push("Task " + (state.items.length + 1));
    render();
  });
}
render();""",
        tags=["studio", "javascript", "state"],
    ),
    _l(
        id="studio-js-async",
        title="Build a loading state",
        concept="Promises, async/await, try/catch/finally",
        level="intermediate",
        language="javascript",
        track="builder",
        rank="builder",
        preview="js",
        preview_html=JS_SCAFFOLD,
        minutes=20,
        project="Async loader",
        skills=["javascript", "async", "errors"],
        teach=[
            "A Promise represents work that finishes later. await pauses the async function until it settles.",
            "try/catch handles a rejected promise. finally runs whether it succeeded or failed.",
            "Always show a loading state. A blank screen looks broken even when the request is fine.",
        ],
        example='async function load() {\n  try { const data = await fakeFetch(); } catch (e) { }\n}',
        build="Build a loader that shows Loading..., awaits fakeFetch(), then shows the title. Handle failure with catch and always log in finally.",
        starter='function fakeFetch() {\n  return new Promise(function (resolve) {\n    setTimeout(function () { resolve({ ok: true, title: "Async lesson" }); }, 400);\n  });\n}\n\n// Write the async load function and call it\n',
        checks=[
            contains("async function", "Write an async function."),
            contains("await ", "Await the fake request."),
            contains("try {", "Wrap the request in try."),
            contains("catch", "Handle failure with catch."),
            contains("finally", "Log in a finally block."),
            contains("Promise", "Use the provided Promise-based request."),
        ],
        hints=[
            "Start by setting app.textContent to Loading...",
            "Inside try, await fakeFetch() and show data.title.",
            "In catch, show a friendly failure message; in finally, log that the request finished.",
        ],
        challenge="Rebuild the loader from memory, then add a retry button that runs the same function again.",
        challenge_starter=JS_BLANK,
        solution="""function fakeFetch() {
  return new Promise(function (resolve) {
    setTimeout(function () { resolve({ ok: true, title: "Async lesson" }); }, 400);
  });
}
async function load() {
  const app = document.querySelector("#app");
  app.textContent = "Loading...";
  try {
    const data = await fakeFetch();
    app.textContent = data.title;
  } catch (error) {
    app.textContent = "Could not load";
  } finally {
    console.log("request finished");
  }
}
load();""",
        tags=["studio", "javascript", "async"],
    ),
    _l(
        id="studio-js-canvas",
        title="Build an animated canvas field",
        concept="Canvas 2D, animation loop, vectors",
        level="advanced",
        language="javascript",
        track="professional",
        rank="engineer",
        preview="js",
        preview_html=JS_SCAFFOLD,
        minutes=24,
        project="Particle field",
        skills=["javascript", "canvas", "animation"],
        teach=[
            "canvas.getContext(\"2d\") gives you a drawing surface. Nothing persists between frames unless you clear it.",
            "requestAnimationFrame schedules the next frame. Call it at the end of the frame function.",
            "Move each particle by a small vector, then draw. The loop is the animation.",
        ],
        example='function frame() {\n  ctx.clearRect(0, 0, canvas.width, canvas.height);\n  requestAnimationFrame(frame);\n}',
        build="Animate a field of particles on the canvas. Clear each frame, move every particle, wrap it at the top, and draw it with arc().",
        starter='const canvas = document.querySelector("#stage");\nconst ctx = canvas.getContext("2d");\n\n// Create the particles and animation loop below\n',
        checks=[
            contains("getContext(", "Get the 2D context."),
            contains("for (", "Create the particles with a loop."),
            contains("clearRect(", "Clear the canvas each frame."),
            contains("arc(", "Draw each particle with arc()."),
            contains("requestAnimationFrame(", "Run the animation loop."),
        ],
        hints=[
            "Build an array of objects with x, y, and r.",
            "In frame(), clearRect, then forEach the particles: move y, wrap, beginPath, arc, fill.",
            "Call requestAnimationFrame(frame) at the end of frame().",
        ],
        challenge="Rebuild the field from memory, then add a second colour layer moving at a different speed.",
        challenge_starter=JS_BLANK,
        solution="""const canvas = document.querySelector("#stage");
const ctx = canvas.getContext("2d");
const dots = [];
for (let i = 0; i < 40; i += 1) {
  dots.push({ x: Math.random() * canvas.width, y: Math.random() * canvas.height, r: 1 + Math.random() * 2 });
}
function frame() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#4fd8ff";
  dots.forEach(function (dot) {
    dot.y -= 0.4;
    if (dot.y < 0) dot.y = canvas.height;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);""",
        tags=["studio", "javascript", "canvas"],
    ),
    _l(
        id="studio-js-app",
        title="Build a persistent mini app",
        concept="Event delegation, storage, defensive parsing",
        level="advanced",
        language="javascript",
        track="professional",
        rank="architect",
        preview="js",
        preview_html=JS_SCAFFOLD,
        minutes=30,
        project="Persistent task app",
        skills=["javascript", "storage", "architecture"],
        teach=[
            "Event delegation puts one listener on a stable parent. It reads event.target.dataset to know what was clicked.",
            "localStorage only stores strings. JSON.stringify writes, JSON.parse reads.",
            "Storage can fail: private mode, quota, or a sandbox. Wrap it in try/catch and keep the app usable.",
        ],
        example='try { localStorage.setItem("key", JSON.stringify(value)); } catch (error) { }',
        build="Build a task app that saves to localStorage, restores on load, adds and removes tasks, and uses event delegation for the list.",
        starter='const app = document.querySelector("#app");\nconst state = { tasks: [] };\n\n// Add save, load, render, and event delegation below\n',
        checks=[
            contains('addEventListener("click"', "Use click events for add and remove."),
            contains("dataset", "Read the task index from a data attribute."),
            contains("localStorage", "Persist the tasks in localStorage."),
            contains("JSON.parse(", "Restore the tasks with JSON.parse."),
            contains("try {", "Guard storage with try/catch."),
            contains("splice(", "Remove a task with splice."),
        ],
        hints=[
            "Write save() and load() around JSON.stringify and JSON.parse.",
            "render() rebuilds the list from state and re-attaches the add handler.",
            "Put one click listener on the list and read event.target.dataset.index.",
        ],
        challenge="Rebuild the app from memory, then add an edit action without breaking persistence.",
        challenge_starter=JS_BLANK,
        solution="""const app = document.querySelector("#app");
const state = { tasks: [] };
function save() {
  try { localStorage.setItem("studio-tasks", JSON.stringify(state.tasks)); } catch (error) { console.log("storage unavailable"); }
}
function load() {
  try {
    const raw = localStorage.getItem("studio-tasks");
    if (raw) state.tasks = JSON.parse(raw);
  } catch (error) { state.tasks = []; }
}
function render() {
  app.innerHTML = '<button id="add">Add</button><ul id="list"></ul>';
  const list = document.querySelector("#list");
  state.tasks.forEach(function (task, index) {
    const li = document.createElement("li");
    li.textContent = task;
    li.dataset.index = index;
    list.appendChild(li);
  });
  document.querySelector("#add").addEventListener("click", function () {
    state.tasks.push("Task " + (state.tasks.length + 1));
    save();
    render();
  });
  list.addEventListener("click", function (event) {
    const index = event.target.dataset.index;
    if (index === undefined) return;
    state.tasks.splice(Number(index), 1);
    save();
    render();
  });
}
load();
render();""",
        tags=["studio", "javascript", "storage"],
    ),
]
