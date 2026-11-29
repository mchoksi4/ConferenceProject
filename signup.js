const registrationForm = document.getElementById("registrationForm");
const attendeeTable = document.getElementById("attendeeTable");
const submitButton = document.getElementById("submitButton");
const cancelEditButton = document.getElementById("cancelEditButton");
const successMessage = document.getElementById("successMessage");
const errorMessage = document.getElementById("errorMessage");

let editingAttendeeId = null;

// Display messages
function showMessage(message, type) {
  successMessage.classList.add("d-none");
  errorMessage.classList.add("d-none");

  const target = type === "success" ? successMessage : errorMessage;
  target.textContent = message;
  target.classList.remove("d-none");
}

// Load attendees from MySQL through the API
async function loadAttendees() {
  try {
    const response = await fetch("/api/attendees");

    if (!response.ok) {
      throw new Error("Unable to load attendees.");
    }

    const attendees = await response.json();
    attendeeTable.innerHTML = "";

    if (attendees.length === 0) {
      attendeeTable.innerHTML = `
        <tr>
          <td colspan="7" class="text-center">No attendees registered yet.</td>
        </tr>`;
      return;
    }

    attendees.forEach((attendee) => {
      const row = document.createElement("tr");

      const values = [
        attendee.attendee_id,
        attendee.full_name,
        attendee.email,
        attendee.participation_type,
        Number(attendee.attendance_confirmed) === 1 ? "Yes" : "No",
        attendee.comments || "",
      ];

      values.forEach((value) => {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });

      const actionsCell = document.createElement("td");

      const editButton = document.createElement("button");
      editButton.textContent = "Edit";
      editButton.className = "btn btn-warning btn-sm me-2";
      editButton.addEventListener("click", () => editAttendee(attendee));

      const deleteButton = document.createElement("button");
      deleteButton.textContent = "Delete";
      deleteButton.className = "btn btn-danger btn-sm";
      deleteButton.addEventListener("click", () =>
        deleteAttendee(attendee.attendee_id),
      );

      actionsCell.append(editButton, deleteButton);
      row.appendChild(actionsCell);
      attendeeTable.appendChild(row);
    });
  } catch (error) {
    console.error("Loading attendees failed:", error);
    showMessage(error.message, "error");
  }
}

// Register or update an attendee
registrationForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!registrationForm.checkValidity()) {
    registrationForm.classList.add("was-validated");
    return;
  }

  const attendee = {
    fullName: document.getElementById("fullName").value.trim(),
    email: document.getElementById("email").value.trim(),
    participationType: document.getElementById("participationType").value,
    attendanceConfirmed: document.getElementById("attendanceConfirmed").checked,
    comments: document.getElementById("comments").value.trim(),
  };

  submitButton.disabled = true;

  try {
    const url = editingAttendeeId
      ? `/api/attendees/${editingAttendeeId}`
      : "/api/attendees";

    const method = editingAttendeeId ? "PUT" : "POST";

    const response = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(attendee),
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Unable to save attendee.");
    }

    showMessage(result.message, "success");
    resetForm();
    await loadAttendees();
  } catch (error) {
    console.error("Saving attendee failed:", error);
    showMessage(error.message, "error");
  } finally {
    submitButton.disabled = false;
  }
});

// Put attendee information into the form for editing
function editAttendee(attendee) {
  editingAttendeeId = attendee.attendee_id;

  document.getElementById("fullName").value = attendee.full_name;
  document.getElementById("email").value = attendee.email;
  document.getElementById("participationType").value =
    attendee.participation_type;
  document.getElementById("attendanceConfirmed").checked =
    Number(attendee.attendance_confirmed) === 1;
  document.getElementById("comments").value = attendee.comments || "";

  submitButton.textContent = "Update Attendee";
  cancelEditButton.classList.remove("d-none");

  successMessage.classList.add("d-none");
  errorMessage.classList.add("d-none");

  window.scrollTo({ top: 0, behavior: "smooth" });
}

// Delete an attendee
async function deleteAttendee(id) {
  if (!confirm("Are you sure you want to delete this attendee?")) {
    return;
  }

  try {
    const response = await fetch(`/api/attendees/${id}`, {
      method: "DELETE",
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.message || "Unable to delete attendee.");
    }

    showMessage(result.message, "success");
    await loadAttendees();
  } catch (error) {
    console.error("Deleting attendee failed:", error);
    showMessage(error.message, "error");
  }
}

// Reset form and editing mode
function resetForm() {
  registrationForm.reset();
  registrationForm.classList.remove("was-validated");

  editingAttendeeId = null;
  submitButton.textContent = "Register for Conference";
  cancelEditButton.classList.add("d-none");
}

cancelEditButton.addEventListener("click", resetForm);

// Load attendees when the page opens
loadAttendees();
