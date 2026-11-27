// The access sign-up (Get the app) and its "remove my email" twin (Privacy).
// Each form posts to the Formspree form in src/site.json `signup`, which emails
// the request to Model & Print. With JavaScript it stays on the page and says
// what happened in plain words; without it, the form posts normally and
// Formspree shows its own thank-you page. Nothing is sent until the person
// presses the button, and nothing is loaded from anyone else's server.
(function () {
  "use strict";
  var DONE = {
    access: "Thank you. You are on the list, and you will get an email when there is room.",
    remove: "Done. Your address will be deleted from the list."
  };
  var FAILED = "That did not go through. Check the address and try again in a minute.";
  document.querySelectorAll("form[data-signup]").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var done = form.querySelector(".done");
      var button = form.querySelector("button[type=submit]");
      button.disabled = true;
      done.textContent = "Sending...";
      fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" }
      }).then(function (reply) {
        if (!reply.ok) throw new Error(String(reply.status));
        form.classList.add("sent");
        done.textContent = DONE[form.dataset.signup] || DONE.access;
      }).catch(function () {
        done.textContent = FAILED;
        button.disabled = false;
      });
    });
  });
})();
