// ---- SMS NOTIFICATIONS ----
var AT_USERNAME = "sandbox";                  
var AT_API_KEY  = "atsk_85724cc260b6b60c4c9623890abe8b00f10c19b1aeb2ff7d8982890a9a390a97a21b9b2a"; 

function normalisePhone(phone) {
  var p = String(phone || "").replace(/\s+/g, "");
  if (p.startsWith("07") || p.startsWith("01")) return "+254" + p.slice(1);
  if (p.startsWith("254"))                       return "+" + p;
  if (p.startsWith("+254"))                      return p;
  return p;
}

function sendSMS(phone, message) {
  var to = normalisePhone(phone);
  if (!to) return;

  var params = new URLSearchParams();
  params.append("username", AT_USERNAME);
  params.append("to",       to);
  params.append("message",  message);

  var proxyUrl = "https://corsproxy.io/?url=https%3A%2F%2Fapi.sandbox.africastalking.com%2Fversion1%2Fmessaging";

  fetch(proxyUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      "apiKey": "atsk_85724cc260b6b60c4c9623890abe8b00f10c19b1aeb2ff7d8982890a9a390a97a21b9b2a"
    },
    body: params.toString()
  })
  .then(function(res) { return res.text(); })
  .then(function(data) {
    console.log("📱 SMS sent to", to, "->", data);
  })
  .catch(function(err) {
    console.warn("📱 SMS failed:", err);
  });
}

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
  claims:    "Claims",
  analysis:  "Analysis"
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
    if (tab === "analysis")   loadAnalysis();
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

// ---- Convert Firebase snapshot to array ----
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
  // SMS notification data is fetched 
  firebase.database().ref("requests/" + requestId).once("value").then(function(snapshot) {
    var data = snapshot.val();
    if (!data) return;

    return firebase.database().ref("requests/" + requestId).update({
      status:    status,
      updatedAt: new Date().toISOString()
    }).then(function() {
      renderRequestsTable();
      loadDashboard();

      // Send SMS if the person has a phone number
      if (data.phone) {
        var msg;
        if (status === "Approved") {
          msg = "Hello " + data.name + ", your food request for \"" + data.food + "\" has been APPROVED by Kibangare FDMS. Our coordinator will contact you shortly to arrange collection.";
        } else if (status === "Rejected") {
          msg = "Hello " + data.name + ", unfortunately your food request for \"" + data.food + "\" could not be fulfilled at this time. Please contact Kibangare FDMS for more info.";
        } else if (status === "Completed") {
          msg = "Hello " + data.name + ", your food request has been marked COMPLETED. Thank you for trusting Kibangare FDMS. We hope this helps your family.";
        }
        if (msg) sendSMS(data.phone, msg);
      }
    });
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
  // Fetch the claim first so we have name, phone, and item for the SMS
  firebase.database().ref("claims/" + claimId).once("value").then(function(snapshot) {
    var data = snapshot.val();
    if (!data) return;

    return firebase.database().ref("claims/" + claimId).update({
      status:    status,
      updatedAt: new Date().toISOString()
    }).then(function() {
      renderClaimsTable();
      loadDashboard();

      // Deduct from inventory when item is marked as Collected
      if (status === "Collected" && data.item && data.qty) {
        var deductQty = parseInt(data.qty) || 0;
        if (deductQty > 0) {
          firebase.database().ref("inventory")
            .orderByChild("name")
            .equalTo(data.item)
            .once("value")
            .then(function(invSnap) {
              if (!invSnap.exists()) {
                console.warn("Inventory deduction: no item found matching name '", data.item, "'");
                return;
              }
              invSnap.forEach(function(child) {
                var currentQty = parseInt(child.val().qty) || 0;
                var newQty = Math.max(0, currentQty - deductQty);
                firebase.database().ref("inventory/" + child.key).update({ qty: newQty })
                  .then(function() {
                    console.log("Inventory updated: '", data.item, "' qty", currentQty, "→", newQty);
                    renderInventoryTable();
                  });
              });
            })
            .catch(function(err) {
              console.error("Inventory deduction error:", err);
            });
        }
      }

      // Send SMS if the person has a phone number
      if (data.phone) {
        var msg;
        if (status === "Approved") {
          msg = "Hello " + data.name + ", your claim for \"" + data.item + "\" has been APPROVED by Kibangare FDMS. Please come to our centre on your preferred collection date. Bring this SMS as confirmation.";
        } else if (status === "Collected") {
          msg = "Hello " + data.name + ", we have recorded that you collected your \"" + data.item + "\". Thank you for visiting Kibangare FDMS. Stay well!";
        } else if (status === "Rejected") {
          msg = "Hello " + data.name + ", unfortunately your claim for \"" + data.item + "\" could not be fulfilled right now. Please contact Kibangare FDMS for more information.";
        }
        if (msg) sendSMS(data.phone, msg);
      }
    });
  }).catch(function(error) {
    console.error("Error updating claim:", error);
  });
}
// ---- ANALYSIS TAB ----
google.charts.load("current", { packages: ["corechart", "bar"] });

function loadAnalysis() {
  var fdb = firebase.database();

  Promise.all([
    fdb.ref("inventory").once("value"),
    fdb.ref("requests").once("value")
  ]).then(function(snapshots) {
    var inventory = snapshotToArray(snapshots[0]);
    var requests  = snapshotToArray(snapshots[1]);

    // ---- Stat pills ----
    var totalItems    = inventory.length;
    var totalRequests = requests.length;
    var pending       = requests.filter(function(r) { return r.data.status === "Pending"; }).length;
    var approved      = requests.filter(function(r) { return r.data.status === "Approved"; }).length;
    var lowStock      = inventory.filter(function(i) { return i.data.qty > 0 && i.data.qty <= 15; }).length;

    document.getElementById("a-totalItems").textContent    = totalItems;
    document.getElementById("a-totalRequests").textContent = totalRequests;
    document.getElementById("a-pendingReq").textContent    = pending;
    document.getElementById("a-approvedReq").textContent   = approved;
    document.getElementById("a-lowStock").textContent      = lowStock;

    // ---- Draw charts once the Google Charts library is ready ----
    google.charts.setOnLoadCallback(function() {
      drawInventoryChart(inventory);
      drawRequestChart(requests);
    });
  }).catch(function(err) {
    console.error("Analysis load error:", err);
  });
}

function drawInventoryChart(inventory) {
  // Aggregate quantity by category
  var categoryTotals = {};
  inventory.forEach(function(item) {
    var cat = item.data.category || "Other";
    var qty = Number(item.data.qty) || 0;
    categoryTotals[cat] = (categoryTotals[cat] || 0) + qty;
  });

  var dataArray = [["Category", "Total Quantity", { role: "style" }]];
  var colours = ["#2e7d32","#1565c0","#f57f17","#6a1b9a","#00838f","#c62828"];
  var i = 0;
  for (var cat in categoryTotals) {
    dataArray.push([cat, categoryTotals[cat], colours[i % colours.length]]);
    i++;
  }

  if (dataArray.length === 1) {
    document.getElementById("inventoryChart").innerHTML =
      '<p style="text-align:center;color:#888;padding-top:140px;">No inventory data yet.</p>';
    return;
  }

  var data = google.visualization.arrayToDataTable(dataArray);

  var options = {
    title: "",
    legend: { position: "none" },
    bar: { groupWidth: "60%" },
    hAxis: { title: "Category", textStyle: { fontSize: 12 } },
    vAxis: { title: "Quantity", minValue: 0 },
    backgroundColor: "transparent",
    chartArea: { left: 60, top: 20, width: "85%", height: "75%" }
  };

  var chart = new google.visualization.ColumnChart(
    document.getElementById("inventoryChart")
  );
  chart.draw(data, options);
}

function drawRequestChart(requests) {
  var counts = { Pending: 0, Approved: 0, Rejected: 0, Completed: 0 };
  requests.forEach(function(r) {
    var s = r.data.status || "Pending";
    if (counts[s] !== undefined) counts[s]++;
    else counts[s] = 1;
  });

  var dataArray = [["Status", "Count", { role: "style" }]];
  var colourMap = {
    Pending:   "#f57f17",
    Approved:  "#2e7d32",
    Rejected:  "#c62828",
    Completed: "#1565c0"
  };
  for (var status in counts) {
    if (counts[status] > 0) {
      dataArray.push([status, counts[status], colourMap[status] || "#888"]);
    }
  }

  if (dataArray.length === 1) {
    document.getElementById("requestChart").innerHTML =
      '<p style="text-align:center;color:#888;padding-top:140px;">No request data yet.</p>';
    return;
  }

  var data = google.visualization.arrayToDataTable(dataArray);

  var options = {
    title: "",
    legend: { position: "none" },
    pieHole: 0.4,
    colors: dataArray.slice(1).map(function(r) { return r[2]; }),
    backgroundColor: "transparent",
    chartArea: { left: 20, top: 20, width: "90%", height: "80%" }
  };

  var chart = new google.visualization.PieChart(
    document.getElementById("requestChart")
  );
  chart.draw(data, options);
}