// Store available sessions and the current attendee's cart.
let sessions = [];
let cart = [];
let attendeeEmail = "";

// Display messages on the page.
function message(text, success) {
  $("#message")
    .text(text)
    .removeClass("d-none alert-success alert-danger")
    .addClass(success ? "alert-success" : "alert-danger");
}

// Format prices.
function money(price) {
  const amount = Number(price);
  return Number.isFinite(amount) ? "$" + amount.toFixed(2) : "$0.00";
}

// Display available sessions.
function showSessions() {
  const search = ($("#search").val() || "").toLowerCase();
  const table = $("#availableSessions").empty();

  sessions
    .filter(function (s) {
      return (
        s.id +
        " " +
        s.description +
        " " +
        s.category +
        " " +
        s.format +
        " " +
        s.speaker
      )
        .toLowerCase()
        .includes(search);
    })
    .forEach(function (s) {
      const row = $("<tr>");

      [s.id, s.description, s.category, s.format, money(s.price)].forEach(
        function (value) {
          row.append($("<td>").text(value));
        },
      );

      const button = $("<button>")
        .addClass("btn btn-primary btn-sm")
        .text("Add to Cart")
        .on("click", function () {
          addToCart(s.id);
        });

      row.append($("<td>").append(button));
      table.append(row);
    });

  if (!table.children().length) {
    table.append(
      $("<tr>").append($("<td colspan='6'>").text("No matching sessions.")),
    );
  }
}

// Display the current attendee's cart.
function showCart() {
  const table = $("#cartItems").empty();
  let total = 0;

  cart.forEach(function (id) {
    const session = sessions.find(function (s) {
      return s.id === id;
    });

    if (!session) return;

    total += Number(session.price);

    const row = $("<tr>");
    row.append($("<td>").text(session.description));
    row.append($("<td>").text(money(session.price)));

    const remove = $("<button>")
      .addClass("btn btn-outline-danger btn-sm")
      .text("Remove")
      .on("click", function () {
        removeFromCart(id);
      });

    row.append($("<td>").append(remove));
    table.append(row);
  });

  if (!table.children().length) {
    table.append(
      $("<tr>").append($("<td colspan='3'>").text("Your cart is empty.")),
    );
  }

  $("#total").text(money(total));
}

// Save this attendee's cart to MySQL.
function saveCart() {
  if (!attendeeEmail) {
    message("Enter your registered email and load your cart first.", false);
    return;
  }

  const items = cart.map(function (id) {
    return { id: id, quantity: 1 };
  });

  $.ajax({
    url: "http://localhost:3000/api/cart",
    type: "POST",
    contentType: "application/json",
    data: JSON.stringify({
      email: attendeeEmail,
      items: items,
    }),
    success: function () {
      showCart();
      message("Your cart was saved successfully!", true);
    },
    error: function (xhr) {
      const errorMessage =
        xhr.responseJSON?.message || "Unable to save your cart.";
      message(errorMessage, false);
    },
  });
}

// Load this attendee's cart from MySQL.
function loadCart() {
  const email = $("#attendeeEmail").val().trim();

  if (!email) {
    message("Please enter your registered email.", false);
    return;
  }

  attendeeEmail = email;
  sessionStorage.setItem("attendeeEmail", attendeeEmail);

  $.ajax({
    url: "http://localhost:3000/api/cart",
    type: "GET",
    data: { email: attendeeEmail },
    success: function (data) {
      cart = data.map(function (item) {
        return item.id;
      });

      showCart();
      message("Your cart has been loaded successfully!", true);
    },
    error: function (xhr) {
      cart = [];
      showCart();

      const errorMessage =
        xhr.responseJSON?.message || "Unable to load your cart.";
      message(errorMessage, false);
    },
  });
}

// Add a session to the current attendee's cart.
function addToCart(id) {
  if (!attendeeEmail) {
    message("Enter your registered email and click Load My Cart first.", false);
    return;
  }

  if (cart.includes(id)) {
    message("This session is already in your cart.", false);
    return;
  }

  cart.push(id);
  saveCart();
}

// Remove a session from the current attendee's cart.
function removeFromCart(id) {
  cart = cart.filter(function (item) {
    return item !== id;
  });

  saveCart();
}

// Search available sessions.
$("#search").on("input", showSessions);

// Load the attendee's cart when requested.
$("#loadCartButton").on("click", loadCart);

// Validate and create a new session.
$("#productForm").on("submit", function (event) {
  event.preventDefault();

  const id = $("#sessionId").val().trim();
  const description = $("#title").val().trim();
  const category = $("#category").val();
  const format = $("#format").val();
  const priceText = $("#price").val();
  const price = Number(priceText);

  if (
    !id ||
    !description ||
    !category ||
    !format ||
    priceText === "" ||
    !Number.isFinite(price) ||
    price < 0
  ) {
    message(
      "Please fill in all required fields and enter a valid price.",
      false,
    );
    return;
  }

  if (
    sessions.some(function (s) {
      return s.id === id;
    })
  ) {
    message("That Session ID already exists.", false);
    return;
  }

  message(
    "Please add new sessions through the Sessions page so they are saved in MySQL.",
    false,
  );
});

// Download the current cart as JSON.
function cartJSON() {
  const items = cart
    .map(function (id) {
      return sessions.find(function (s) {
        return s.id === id;
      });
    })
    .filter(Boolean);

  return {
    attendeeEmail: attendeeEmail,
    items: items,
    total: items.reduce(function (sum, s) {
      return sum + Number(s.price);
    }, 0),
  };
}

$("#downloadButton").on("click", function () {
  const file = new Blob([JSON.stringify(cartJSON(), null, 2)], {
    type: "application/json",
  });

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");

  link.href = url;
  link.download = "conference-cart.json";
  link.click();

  URL.revokeObjectURL(url);
});

// Submit cart to MySQL.
$("#sendButton").on("click", function () {
  if (!attendeeEmail) {
    message("Enter your registered email and load your cart first.", false);
    return;
  }

  if (cart.length === 0) {
    message("Add a session before submitting your cart.", false);
    return;
  }

  saveCart();
});

// Load sessions directly from MySQL through the API.
$.ajax({
  url: "http://localhost:3000/api/sessions",
  type: "GET",

  success: function (data) {
    sessions = data.map(function (s) {
      return {
        id: String(s.id),
        description: s.description,
        category: s.category,
        format: s.format,
        price: Number(s.price),
        speaker: s.speaker || "",
      };
    });

    showSessions();
    showCart();
  },

  error: function (xhr) {
    console.error("Loading sessions failed:", xhr.responseText);
    message("Unable to load sessions from the database.", false);
  },
});
