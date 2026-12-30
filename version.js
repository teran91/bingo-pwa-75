window.BINGO_APP_VERSION = "v169";
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".bingo-version").forEach((element) => {
    element.textContent = `Bingo 75 · Versión ${window.BINGO_APP_VERSION}`;
  });
});
