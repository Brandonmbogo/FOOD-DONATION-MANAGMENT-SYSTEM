
document.addEventListener("DOMContentLoaded", function() {
  var loginForm  = document.getElementById("loginForm");
  var loginError = document.getElementById("loginError");
  var loginBtn   = document.getElementById("loginBtn");

  if (!loginForm) return;

  // If already logged in, go straight to dashboard
  firebase.auth().onAuthStateChanged(function(user) {
    if (user) {
      window.location.href = "Admin.html";
    }
  });

  loginForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    loginError.classList.add("hidden");

    var email    = document.getElementById("adminEmail").value.trim();
    var password = document.getElementById("adminPass").value;

    if (!email || !password) {
      showError("Please enter both email and password.");
      return;
    }

    loginBtn.textContent = "Logging in…";
    loginBtn.disabled = true;

    try {
      await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      await firebase.auth().signInWithEmailAndPassword(email, password);
      window.location.href = "Admin.html";
    } catch (error) {
      var msg = "Login failed. Please check your credentials.";
      if (error.code === "auth/user-not-found" || error.code === "auth/wrong-password" || error.code === "auth/invalid-credential") {
        msg = "Wrong email or password.";
      } else if (error.code === "auth/invalid-email") {
        msg = "Please enter a valid email address.";
      } else if (error.code === "auth/too-many-requests") {
        msg = "Too many failed attempts. Please try again later.";
      }
      showError(msg);
      loginBtn.textContent = "Login";
      loginBtn.disabled = false;
    }
  });

  function showError(message) {
    loginError.textContent = message;
    loginError.classList.remove("hidden");
  }
});