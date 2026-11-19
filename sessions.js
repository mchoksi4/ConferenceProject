
let sessions = [];
let editingSessionId = null;

const sessionForm = document.getElementById("sessionForm");
const sessionIdInput = document.getElementById("sessionId");
const sessionTitleInput = document.getElementById("sessionTitle");
const sessionCategoryInput = document.getElementById("sessionCategory");
const sessionFormatInput = document.getElementById("sessionFormat");
const sessionInfoInput = document.getElementById("sessionInfo");
const sessionTable = document.getElementById("sessionTable");
const sessionTableBody = document.getElementById("sessionTableBody");
const formHeading = document.getElementById("formHeading");
const submitButton = document.getElementById("submitButton");
const cancelButton = document.getElementById("cancelButton");
const formMessage = document.getElementById("formMessage");
const emptyMessage = document.getElementById("emptyMessage");
const searchInput = document.getElementById("searchInput");
const sessionPriceInput = document.getElementById("sessionPrice");


console.log("Session ID:", sessionIdInput);
console.log("Session Title:", sessionTitleInput);
console.log("Category:", sessionCategoryInput);
console.log("Format:", sessionFormatInput);
console.log("Info:", sessionInfoInput);
console.log("Price:", sessionPriceInput);



// ==========================================
// DISPLAY MESSAGES
// ==========================================

function showMessage(message, type) {
  formMessage.textContent = message;
  formMessage.className = `mt-3 alert alert-${type}`;
}


// ==========================================
// CONVERT MYSQL DATA
// ==========================================

function fixSessionData(data) {
  return data.map(function(s) {
    return {
      sessionId: s.id,
      sessionTitle: s.description,
      sessionCategory: s.category,
      sessionFormat: s.format || "",
      sessionInfo: s.speaker || "",
      price: Number(s.price) || 0
    };
  });
}


// ==========================================
// CREATE TABLE CELLS
// ==========================================

function createCell(value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "—";
  return cell;
}


// ==========================================
// DISPLAY SESSIONS
// ==========================================

function renderSessions() {
  sessionTableBody.replaceChildren();

  const searchText = searchInput.value.toLowerCase().trim();
  let visibleCount = 0;

  sessions.forEach(function(session) {
    const row = document.createElement("tr");

    row.appendChild(createCell(session.sessionId));
    row.appendChild(createCell(session.sessionTitle));
    row.appendChild(createCell(session.sessionCategory));
    row.appendChild(createCell(session.sessionFormat));
    row.appendChild(createCell(session.sessionInfo));
    row.appendChild(
      createCell("$" + Number(session.price).toFixed(2))
    );

    const actionsCell = document.createElement("td");

    const updateButton = document.createElement("button");
    updateButton.type = "button";
    updateButton.className = "btn btn-sm btn-warning me-2 mb-1";
    updateButton.textContent = "Update";

    updateButton.addEventListener("click", function() {
      editSession(session.sessionId);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-sm btn-danger mb-1";
    deleteButton.textContent = "Delete";

    deleteButton.addEventListener("click", function() {
      deleteSession(session.sessionId);
    });

    actionsCell.append(updateButton, deleteButton);
    row.appendChild(actionsCell);

    if (row.textContent.toLowerCase().includes(searchText)) {
      sessionTableBody.appendChild(row);
      visibleCount++;
    }
  });

  emptyMessage.hidden = visibleCount > 0;

  if (sessions.length === 0) {
    emptyMessage.textContent = "No sessions found. Add a session below.";
  } else if (visibleCount === 0) {
    emptyMessage.textContent = "No sessions match your search.";
  } else {
    emptyMessage.textContent = "";
  }
}


// ==========================================
// RESET FORM
// ==========================================

function resetSessionForm() {
  sessionForm.reset();
  sessionForm.classList.remove("was-validated");

  editingSessionId = null;
  sessionIdInput.readOnly = false;

  formHeading.textContent = "Add a Conference Session";
  submitButton.textContent = "Add Session";
  cancelButton.hidden = true;

  formMessage.textContent = "";
  formMessage.className = "mt-3";
}


// ==========================================
// EDIT SESSION
// ==========================================

function editSession(id) {
  const session = sessions.find(function(item) {
    return item.sessionId === id;
  });

  if (!session) {
    return;
  }

  editingSessionId = id;

  sessionIdInput.value = session.sessionId;
  sessionTitleInput.value = session.sessionTitle;
  sessionCategoryInput.value = session.sessionCategory;
  sessionFormatInput.value = session.sessionFormat;
  sessionInfoInput.value = session.sessionInfo;
  sessionPriceInput.value = session.price;

  sessionIdInput.readOnly = true;

  formHeading.textContent = "Update Conference Session";
  submitButton.textContent = "Save Changes";
  cancelButton.hidden = false;

  formMessage.textContent = "";
  formMessage.className = "mt-3";

  sessionForm.classList.remove("was-validated");

  sessionForm.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}


// ==========================================
// LOAD SESSIONS FROM MYSQL
// ==========================================

async function loadSessions() {
  try {
    const response = await fetch("/api/sessions");

    if (!response.ok) {
      throw new Error("Unable to load sessions.");
    }

    const data = await response.json();

    sessions = fixSessionData(data);

    renderSessions();

    console.log("Sessions loaded from MySQL:", sessions);

  } catch (error) {
    console.error("Error loading sessions:", error);

    showMessage(
      "Unable to load sessions from the database.",
      "danger"
    );
  }
}


// ==========================================
// ADD OR UPDATE SESSION
// ==========================================

sessionForm.addEventListener("submit", async function(event) {
  event.preventDefault();

  sessionForm.classList.add("was-validated");

  if (!sessionForm.checkValidity()) {
    showMessage(
      "Please complete all required fields.",
      "danger"
    );
    return;
  }

  const session = {
    id: sessionIdInput.value.trim(),
    description: sessionTitleInput.value.trim(),
    category: sessionCategoryInput.value,
    format: sessionFormatInput.value,
    speaker: sessionInfoInput.value.trim(),
    price: Number(sessionPriceInput.value)
  };

  if (
    !session.id ||
    !session.description ||
    !Number.isFinite(session.price) ||
    session.price < 0
  ) {
    showMessage(
      "Please enter valid session information.",
      "danger"
    );
    return;
  }

  let url = "/api/sessions";
  let method = "POST";

  if (editingSessionId !== null) {
    url = "/api/sessions/" +
      encodeURIComponent(editingSessionId);

    method = "PUT";
  }

  submitButton.disabled = true;

  try {
    const response = await fetch(url, {
      method: method,
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(session)
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Unable to save session."
      );
    }

    const successMessage = editingSessionId === null
      ? "Session added successfully!"
      : "Session updated successfully!";

    resetSessionForm();

    await loadSessions();

    showMessage(successMessage, "success");

  } catch (error) {
    console.error("Error saving session:", error);

    showMessage(error.message, "danger");

  } finally {
    submitButton.disabled = false;
  }
});


// ==========================================
// DELETE SESSION
// ==========================================

async function deleteSession(id) {
  const session = sessions.find(function(item) {
    return item.sessionId === id;
  });

  if (!session) {
    return;
  }

  if (!window.confirm(
    `Delete "${session.sessionTitle}"?`
  )) {
    return;
  }

  try {
    const response = await fetch(
      "/api/sessions/" + encodeURIComponent(id),
      {
        method: "DELETE"
      }
    );

    const result = await response.json();

    if (!response.ok) {
      throw new Error(
        result.message || "Unable to delete session."
      );
    }

    if (editingSessionId === id) {
      resetSessionForm();
    }

    await loadSessions();

    showMessage(
      "Session deleted successfully!",
      "success"
    );

  } catch (error) {
    console.error("Error deleting session:", error);

    showMessage(error.message, "danger");
  }
}


// ==========================================
// CANCEL EDITING
// ==========================================

cancelButton.addEventListener(
  "click",
  resetSessionForm
);

sessionForm.addEventListener("reset", function() {
  sessionForm.classList.remove("was-validated");
});


// ==========================================
// SEARCH SESSIONS
// ==========================================

$("#searchInput").on("input", renderSessions);


// ==========================================
// DOWNLOAD SESSIONS AS JSON
// ==========================================

const exportButton = document.createElement("button");

exportButton.type = "button";
exportButton.className = "btn btn-outline-primary mb-3";
exportButton.textContent = "Download Updated JSON";

sessionTable.parentElement.insertAdjacentElement(
  "beforebegin",
  exportButton
);

exportButton.addEventListener("click", function() {
  const blob = new Blob(
    [JSON.stringify(sessions, null, 2)],
    {
      type: "application/json"
    }
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = "sessions.json";
  link.click();

  URL.revokeObjectURL(url);
});


// ==========================================
// LOAD DATABASE SESSIONS ON PAGE START
// ==========================================

loadSessions();
