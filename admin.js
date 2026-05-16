// ---- AUTH ----
firebase.auth().onAuthStateChanged(function(user) {
  if (user) {
    document.getElementById("adminDashboard").style.display = "";
    document.getElementById("adminName").textContent = user.email.split("@")[0];
    loadDashboard();
  } else {
    window.location.href = "Index.html";
  }
});

// ---- LOGOUT ----
var logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
  logoutBtn.addEventListener("click", function() {
    firebase.auth().signOut().then(function() {
      window.location.href = "login.html";
    });
  });
}

// ---- SIDEBAR TAB NAVIGATION ----
var tabTitles = {
  dashboard: "Dashboard",
  inventory: "Food Inventory",
  requests:  "Food Requests",
  donors:    "Donors",
  claims:    "Claims"
};

document.querySelectorAll(".sidebar-link").forEach(function(link) {
  link.addEventListener("click", function(e) {
    e.preventDefault();

    // Update active class on sidebar links
    document.querySelectorAll(".sidebar-link").forEach(function(l) {
      l.classList.remove("active");
    });
    this.classList.add("active");

    // Hide all tabs by removing active only
    document.querySelectorAll(".tab-content").forEach(function(t) {
      t.classList.remove("active");
    });

    // Show selected tab by adding active
    var tab = this.getAttribute("data-tab");
    document.getElementById("tab-" + tab).classList.add("active");
    document.getElementById("pageTitle").textContent = tabTitles[tab];

    // Load content for that tab
    if (tab === "dashboard")  loadDashboard();
    if (tab === "inventory")  renderInventoryTable();
    if (tab === "requests")   renderRequestsTable();
    if (tab === "donors")     renderDonorsTable();
    if (tab === "claims")     renderClaimsTable();
  });
});

// ---- HELPER: Escape HTML to prevent XSS ----
function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---- HELPER: Convert Firebase snapshot to array ----
function snapshotToArray(snapshot) {
  var data = snapshot.val();
  if (!data) return [];
  return Object.keys(data).map(function(key) {
    return { id: key, data: data[key] };
  });
}

// ---- DASHBOARD ----
function loadDashboard() {
  var fdb = firebase.database();

  Promise.all([
    fdb.ref("inventory").once("value"),
    fdb.ref("requests").once("value"),
    fdb.ref("donors").once("value"),
    fdb.ref("claims").once("value")
  ]).then(function(snapshots) {
    var inventory = snapshotToArray(snapshots[0]);
    var requests  = snapshotToArray(snapshots[1]);
    var donors    = snapshotToArray(snapshots[2]);
    var claims    = snapshotToArray(snapshots[3]);

    var lowStock     = inventory.filter(function(i) { return i.data.qty > 0 && i.data.qty <= 15; }).length;
    var pending      = requests.filter(function(r) { return r.data.status === "Pending"; }).length;
    var pendingClaims = claims.filter(function(c) { return c.data.status === "Pending"; }).length;

    document.getElementById("d-inventory").textContent = inventory.length;
    document.getElementById("d-requests").textContent  = pending;
    document.getElementById("d-donors").textContent    = donors.length;
    document.getElementById("d-low").textContent       = lowStock;
    var claimsEl = document.getElementById("d-claims");
    if (claimsEl) claimsEl.textContent = pendingClaims;

    // Sort by createdAt 
    var recentRequests = requests
      .filter(function(r) { return r.data && r.data.name; })
      .sort(function(a, b) {
        return new Date(b.data.createdAt || 0) - new Date(a.data.createdAt || 0);
      })
      .slice(0, 5);

    var tbody = document.getElementById("recentBody");
    tbody.innerHTML = recentRequests.map(function(r) {
      return '<tr>' +
        '<td>' + esc(r.data.name) + '</td>' +
        '<td>' + esc(r.data.location) + '</td>' +
        '<td><span class="badge badge-' + r.data.status.toLowerCase() + '">' + esc(r.data.status) + '</span></td>' +
      '</tr>';
    }).join("");
  }).catch(function(err) {
    console.error("Dashboard load error:", err);
  });
}

// ---- INVENTORY TABLE ----
function renderInventoryTable(filter) {
  firebase.database().ref("inventory").once("value").then(function(snapshot) {
    var items = snapshotToArray(snapshot);

    if (filter) {
      var q = filter.toLowerCase();
      items = items.filter(function(item) {
        return (item.data.name     || '').toLowerCase().includes(q) ||
               (item.data.category || '').toLowerCase().includes(q);
      });
    }

    renderInventoryRows(items);
  }).catch(function(err) {
    console.error("Error loading inventory:", err);
  });
}

function renderInventoryRows(items) {
  var tbody = document.getElementById("inventoryBody");
  if (!tbody) return;

  if (items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#888;">No items found.</td></tr>';
    return;
  }

  tbody.innerHTML = items.map(function(item) {
    var d = item.data;
    var status = stockStatus(d.qty);
    return '<tr>' +
      '<td>' + esc(d.name) + '</td>' +
      '<td>' + esc(d.category) + '</td>' +
      '<td>' + esc(d.qty) + '</td>' +
      '<td>' + esc(d.unit) + '</td>' +
      '<td><span class="badge ' + status.cls + '">' + status.label + '</span></td>' +
      '<td>' +
        '<button class="btn-edit" onclick="editItem(\'' + esc(item.id) + '\')">✏️ Edit</button>' +
        '<button class="btn-delete" onclick="deleteItem(\'' + esc(item.id) + '\')">🗑️ Delete</button>' +
      '</td>' +
    '</tr>';
  }).join("");
}

function filterInventory() {
  renderInventoryTable(document.getElementById("invSearch").value);
}

// Show Add Item Modal
function showAddItemModal() {
  editingItemId = null;
  document.getElementById("modalTitle").textContent = "Add Food Item";
  document.getElementById("itemForm").reset();
  document.getElementById("itemModal").classList.remove("hidden");
}

var editingItemId = null;

// Edit existing item
function editItem(itemId) {
  firebase.database().ref("inventory/" + itemId).once("value").then(function(snapshot) {
    var item = snapshot.val();
    if (!item) return;

    editingItemId = itemId;

    document.getElementById("modalTitle").textContent = "Edit Food Item";
    document.getElementById("itemName").value = item.name;
    document.getElementById("itemCategory").value = item.category;
    document.getElementById("itemQty").value = item.qty;
    document.getElementById("itemUnit").value = item.unit;
    document.getElementById("itemModal").classList.remove("hidden");
  }).catch(function(err) {
    console.error("Error fetching item:", err);
  });
}

// Delete item
function deleteItem(itemId) {
  if (!confirm("Delete this item?")) return;

  firebase.database().ref("inventory/" + itemId).remove().then(function() {
    renderInventoryTable();
    loadDashboard();
  }).catch(function(error) {
    console.error("Error deleting item:", error);
  });
}

// Save item (add or edit)
var itemForm = document.getElementById("itemForm");
if (itemForm) {
  itemForm.addEventListener("submit", function(e) {
    e.preventDefault();
    
    var item = {
      name: document.getElementById("itemName").value.trim(),
      category: document.getElementById("itemCategory").value,
      qty: parseInt(document.getElementById("itemQty").value),
      unit: document.getElementById("itemUnit").value,
      updatedAt: new Date().toISOString()
    };

    if (editingItemId) {
      // Update existing
      firebase.database().ref("inventory/" + editingItemId).update(item).then(function() {
        closeModal("itemModal");
        renderInventoryTable();
        loadDashboard();
      }).catch(function(error) {
        console.error("Error updating item:", error);
        alert("Error saving item");
      });
    } else {
      // Add new
      item.createdAt = new Date().toISOString();
      firebase.database().ref("inventory").push(item).then(function() {
        closeModal("itemModal");
        renderInventoryTable();
        loadDashboard();
      }).catch(function(error) {
        console.error("Error adding item:", error);
        alert("Error saving item");
      });
    }
  });
}

// ---- REQUESTS TABLE ----
function renderRequestsTable(filter) {
  firebase.database().ref("requests").once("value").then(function(snapshot) {
    var requests = snapshotToArray(snapshot);

    if (filter) {
      var q = filter.toLowerCase();
      requests = requests.filter(function(req) {
        var d = req.data;
        return (d.name     || '').toLowerCase().includes(q) ||
               (d.location || '').toLowerCase().includes(q) ||
               (d.food     || '').toLowerCase().includes(q) ||
               (d.status   || '').toLowerCase().includes(q);
      });
    }

    var tbody = document.getElementById("requestsBody");
    if (!tbody) return;

    if (requests.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#888;">No requests found.</td></tr>';
      return;
    }

    tbody.innerHTML = requests.map(function(req) {
      var d = req.data;
      var status = (d.status || 'Pending');
      return '<tr>' +
        '<td>' + esc(d.name) + '</td>' +
        '<td>' + esc(d.phone) + '</td>' +
        '<td>' + esc(d.location) + '</td>' +
        '<td>' + esc(d.familySize) + '</td>' +
        '<td>' + esc(d.food) + '</td>' +
        '<td><span class="badge badge-' + status.toLowerCase() + '">' + esc(status) + '</span></td>' +
        '<td>' +
          '<select onchange="updateRequestStatus(\'' + esc(req.id) + '\', this.value)" class="status-select">' +
            '<option value="Pending"   ' + (status === 'Pending'   ? 'selected' : '') + '>Pending</option>' +
            '<option value="Approved"  ' + (status === 'Approved'  ? 'selected' : '') + '>Approved</option>' +
            '<option value="Rejected"  ' + (status === 'Rejected'  ? 'selected' : '') + '>Rejected</option>' +
            '<option value="Completed" ' + (status === 'Completed' ? 'selected' : '') + '>Completed</option>' +
          '</select>' +
        '</td>' +
      '</tr>';
    }).join("");
  }).catch(function(err) {
    console.error("Error loading requests:", err);
  });
}

function filterRequests() {
  renderRequestsTable(document.getElementById("reqSearch").value);
}

function updateRequestStatus(requestId, status) {
  firebase.database().ref("requests/" + requestId).update({
    status: status,
    updatedAt: new Date().toISOString()
  }).then(function() {
    renderRequestsTable();
    loadDashboard();
  }).catch(function(error) {
    console.error("Error updating request:", error);
  });
}

// ---- DONORS TABLE ----
function renderDonorsTable() {
  firebase.database().ref("donors").once("value").then(function(snapshot) {
    var donors = snapshotToArray(snapshot);

    var tbody = document.getElementById("donorsBody");
    if (!tbody) return;

    if (donors.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#888;">No donors yet.</td></tr>';
      return;
    }

    tbody.innerHTML = donors.map(function(donor) {
      var d = donor.data;
      var dateStr = d.date ? new Date(d.date).toLocaleDateString() : '—';
      return '<tr>' +
        '<td>' + esc(d.name  || '—') + '</td>' +
        '<td>' + esc(d.phone || '—') + '</td>' +
        '<td>' + esc(d.items || '—') + '</td>' +
        '<td>' + dateStr + '</td>' +
        '<td>' +
          '<button class="btn-delete" onclick="deleteDonor(\'' + esc(donor.id) + '\')">🗑️ Delete</button>' +
        '</td>' +
      '</tr>';
    }).join("");
  }).catch(function(err) {
    console.error("Error loading donors:", err);
  });
}

function deleteDonor(donorId) {
  if (!confirm("Delete this donor record?")) return;

  firebase.database().ref("donors/" + donorId).remove().then(function() {
    renderDonorsTable();
    loadDashboard();
  }).catch(function(error) {
    console.error("Error deleting donor:", error);
  });
}

function showAddDonorModal() {
  document.getElementById("donorForm").reset();
  document.getElementById("donorModal").classList.remove("hidden");
}

var donorForm = document.getElementById("donorForm");
if (donorForm) {
  donorForm.addEventListener("submit", function(e) {
    e.preventDefault();
    
    var donor = {
      name: document.getElementById("donorName").value.trim(),
      phone: document.getElementById("donorPhone").value.trim(),
      items: document.getElementById("donorItems").value.trim(),
      date: new Date().toISOString()
    };

    firebase.database().ref("donors").push(donor).then(function() {
      closeModal("donorModal");
      donorForm.reset();
      renderDonorsTable();
      loadDashboard();
    }).catch(function(error) {
      console.error("Error adding donor:", error);
      alert("Error adding donor");
    });
  });
}


// ---- UTILITY FUNCTIONS ----
function stockStatus(qty) {
  if (qty <= 0)  return { label: "Out of Stock", cls: "badge-out" };
  if (qty <= 15) return { label: "Low Stock", cls: "badge-low" };
  return            { label: "Available", cls: "badge-available" };
}

function closeModal(modalId) {
  document.getElementById(modalId).classList.add("hidden");
}

// ---- CLAIMS TABLE ----
function renderClaimsTable(filter) {
  firebase.database().ref("claims").once("value").then(function(snapshot) {
    var claims = snapshotToArray(snapshot);

    if (filter) {
      var q = filter.toLowerCase();
      claims = claims.filter(function(c) {
        var d = c.data;
        return (d.name   || '').toLowerCase().includes(q) ||
               (d.phone  || '').toLowerCase().includes(q) ||
               (d.item   || '').toLowerCase().includes(q) ||
               (d.status || '').toLowerCase().includes(q);
      });
    }

    var tbody = document.getElementById("claimsBody");
    if (!tbody) return;

    if (claims.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#888;">No claims found.</td></tr>';
      return;
    }

    tbody.innerHTML = claims.map(function(claim) {
      var d = claim.data;
      var status = d.status || "Pending";
      var dateStr = d.date ? new Date(d.date).toLocaleDateString() : "—";
      return '<tr>' +
        '<td>' + esc(d.name  || '—') + '</td>' +
        '<td>' + esc(d.phone || '—') + '</td>' +
        '<td>' + esc(d.item  || '—') + '</td>' +
        '<td>' + esc(d.qty   || '—') + '</td>' +
        '<td>' + dateStr + '</td>' +
        '<td><span class="badge badge-' + status.toLowerCase() + '">' + esc(status) + '</span></td>' +
        '<td>' +
          '<select onchange="updateClaimStatus(\'' + esc(claim.id) + '\', this.value)" class="status-select">' +
            '<option value="Pending"   ' + (status === 'Pending'   ? 'selected' : '') + '>Pending</option>' +
            '<option value="Approved"  ' + (status === 'Approved'  ? 'selected' : '') + '>Approved</option>' +
            '<option value="Collected" ' + (status === 'Collected' ? 'selected' : '') + '>Collected</option>' +
            '<option value="Rejected"  ' + (status === 'Rejected'  ? 'selected' : '') + '>Rejected</option>' +
          '</select>' +
        '</td>' +
      '</tr>';
    }).join("");
  }).catch(function(err) {
    console.error("Error loading claims:", err);
  });
}

function filterClaims() {
  renderClaimsTable(document.getElementById("claimSearch").value);
}

function updateClaimStatus(claimId, status) {
  firebase.database().ref("claims/" + claimId).update({
    status: status,
    updatedAt: new Date().toISOString()
  }).then(function() {
    renderClaimsTable();
    loadDashboard();
  }).catch(function(error) {
    console.error("Error updating claim:", error);
  });
}