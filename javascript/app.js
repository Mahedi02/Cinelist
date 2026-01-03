// JAVASCRIPT/app.js
document.addEventListener("DOMContentLoaded", () => {
  const registerForm = document.getElementById("register-form");
  const loginForm = document.getElementById("login-form");

  const handleFormSubmission = async (formElement, endpoint) => {
    const formData = new FormData(formElement);
    const data = Object.fromEntries(formData.entries());

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (response.ok) {
        const successMessage = endpoint.includes("register")
          ? "Registration Successful! You can now sign in."
          : "Login Successful!";

        //alert(successMessage);

        // Redirect to correct html path
        window.location.href = result.redirect || "/html/login.html";
      } else {
        alert(`Operation failed: ${result.message}`);
      }
    } catch (error) {
      console.error("Error submitting form:", error);
      alert("A network error occurred. Please try again.");
    }
  };

  if (registerForm) {
    registerForm.addEventListener("submit", (e) => {
      e.preventDefault();
      handleFormSubmission(registerForm, "/api/register");
    });
  }

  if (loginForm) {
    loginForm.addEventListener("submit", (e) => {
      e.preventDefault();
      handleFormSubmission(loginForm, "/api/login");
    });
  }

  const startBtn = document.getElementById("get-started-btn");
  const startEmail = document.getElementById("start-email");

  if (startBtn && startEmail) {
    startBtn.addEventListener("click", async () => {
      const email = startEmail.value.trim();

      if (!email) {
        // Fixed: Redirect relative to server root
        window.location.href = "/html/register.html";
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        alert("Please enter a valid email address.");
        return;
      }

      try {
        const response = await fetch("/api/check-email", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email }),
        });

        const result = await response.json();

        // Redirect returned by server
        window.location.href = result.redirect;
      } catch (error) {
        console.error("Email check failed:", error);

        // Fallback
        window.location.href = "/html/register.html";
      }
    });
  }
});
