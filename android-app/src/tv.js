import { Device } from "./device.js";

const controls = "button, input, select, textarea, a[href], [tabindex='0']";
const directions = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

export const isTv = () => document.body.classList.contains("tv");

function choices(root) {
  return [...root.querySelectorAll(controls)].filter((element) =>
    !element.matches(":disabled") && element.getClientRects().length &&
    getComputedStyle(element).visibility === "visible"
  );
}

function focus(element) {
  if (!element) return;
  element.focus({ preventScroll: true });
  element.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function nextControl(current, elements, [dx, dy]) {
  const origin = current.getBoundingClientRect();
  const centerX = origin.left + origin.width / 2;
  const centerY = origin.top + origin.height / 2;
  let best;
  let bestScore = Infinity;
  for (const element of elements) {
    if (element === current) continue;
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2 - centerX;
    const y = rect.top + rect.height / 2 - centerY;
    const forward = x * dx + y * dy;
    if (forward <= 1) continue;
    const sideways = dx
      ? Math.max(origin.top - rect.bottom, rect.top - origin.bottom, 0)
      : Math.max(origin.left - rect.right, rect.left - origin.right, 0);
    const score = forward + 3 * sideways + Math.abs(dx ? y : x) * 0.1;
    if (score < bestScore) {
      best = element;
      bestScore = score;
    }
  }
  return best;
}

export function rememberTvFocus(root) {
  return isTv() && root.contains(document.activeElement) ? choices(root).indexOf(document.activeElement) : -1;
}

export function restoreTvFocus(root, index = -1) {
  if (!isTv() || document.body.classList.contains("playing")) return;
  if (index < 0 && document.activeElement !== document.body) return;
  focus(choices(root)[index] || choices(root)[0] || document.querySelector("#tabs .on"));
}

export async function setupTv(player) {
  const { tv, testBuild } = await Device.displayMode();
  if (!tv) return testBuild;
  document.body.classList.add("tv");

  document.addEventListener("keydown", (event) => {
    const direction = directions[event.key];
    const current = document.activeElement;
    const playing = document.body.classList.contains("playing");
    const confirm = event.key === "Enter";
    if (playing && player.handleTvKey(event.key)) {
      event.preventDefault();
      return;
    }
    if (!direction && !confirm) return;
    if (current.matches("input:not([type=range]):not([type=checkbox]), textarea")) {
      if (confirm && !event.repeat) current.click();
      if (confirm || direction[0]) return;
    }
    if (playing && current.matches("input[type=range]") && direction?.[0]) {
      event.preventDefault();
      player.seekTv(direction[0]);
      return;
    }
    if (!direction) {
      if (current === document.body) {
        event.preventDefault();
        restoreTvFocus(document.getElementById("view"));
      }
      return;
    }
    const menu = playing && player.root.querySelector(".p-menu:not([hidden])");
    const tabs = document.getElementById("tabs");
    const view = document.getElementById("view");
    const inTabs = tabs.contains(current);
    const root = playing ? (menu || player.root) : (inTabs ? tabs : view);
    const elements = choices(root);
    event.preventDefault();
    if (!elements.includes(current)) {
      focus(elements[0]);
      return;
    }
    let next = nextControl(current, elements, direction);
    if (!next && !playing && direction[0] === (inTabs ? 1 : -1)) {
      next = nextControl(current, choices(inTabs ? view : tabs), direction);
    }
    focus(next);
  });
  return testBuild;
}
