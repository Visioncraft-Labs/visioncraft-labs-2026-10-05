/* Contact channel choices. Only the existing website submit action sends form data to Netlify. */
(() => {
  "use strict";
  const form = document.getElementById("projectForm");
  if (!form) return;
  const status = document.getElementById("form-status");
  const reviewPanel = document.getElementById("draft-actions");
  const reviewText = document.getElementById("email-draft");
  const names = [
    ["name", "Name"], ["company", "Company"], ["email", "Email"],
    ["phone", "Phone / WhatsApp"], ["project", "Project type"],
    ["budget", "Estimated budget"], ["timeline", "Timeline"],
    ["description", "Project description"]
  ];
  function prepareBrief() {
    if (!form.reportValidity()) {
      status.textContent = "Please complete the required fields before choosing how to send.";
      return null;
    }
    if (form.elements.website && form.elements.website.value) return null;
    const values = new FormData(form);
    const project = String(values.get("project") || "New project").trim();
    const body = "Project Enquiry | VisionCraft Labs\n\n" +
      names.map(([key, label]) => label + ": " + (String(values.get(key) || "").trim() || "Not specified")).join("\n\n");
    return {project, body};
  }
  document.getElementById("email-project-draft")?.addEventListener("click", () => {
    const prepared = prepareBrief();
    if (!prepared) return;
    status.textContent = "Your email app will open a draft. Review it and press Send there.";
    const subject = encodeURIComponent("Project enquiry: " + prepared.project);
    window.location.href = "mailto:info@visioncraft-labs.com?subject=" + subject +
      "&body=" + encodeURIComponent(prepared.body);
  });
  document.getElementById("whatsapp-project-draft")?.addEventListener("click", () => {
    const prepared = prepareBrief();
    if (!prepared) return;
    status.textContent = "WhatsApp will open a draft. Review the message and press Send there.";
    const url = "https://wa.me/923134401005?text=" + encodeURIComponent(prepared.body);
    window.location.assign(url);
  });
  document.getElementById("copy-project-brief")?.addEventListener("click", async () => {
    const prepared = prepareBrief();
    if (!prepared) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(prepared.body);
      status.textContent = "Project brief copied. Paste it into your chosen app and send it.";
    } catch {
      reviewText.value = prepared.body;
      reviewPanel.hidden = false;
      reviewText.focus();
      reviewText.select();
      status.textContent = "Select and copy your prepared brief below.";
    }
  });
})();