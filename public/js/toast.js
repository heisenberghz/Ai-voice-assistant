/**
 * JARVIS V3 — Toast Notification System
 * Elegant tech-themed notification cards that slide in from the screen corner.
 */

class JarvisToast {
  constructor() {
    this.container = document.createElement("div");
    this.container.id = "toast-container";
    this.container.style.position = "fixed";
    this.container.style.top = "90px"; // Just below header
    this.container.style.right = "20px";
    this.container.style.display = "flex";
    this.container.style.flexDirection = "column";
    this.container.style.gap = "10px";
    this.container.style.zIndex = "100";
    this.container.style.pointerEvents = "none";
    document.body.appendChild(this.container);
  }

  /**
   * Show a toast message.
   * Type can be: 'info' (cyan), 'success' (green), 'warning' (yellow), 'error' (red)
   */
  show(message, type = "info", duration = 3500) {
    const toast = document.createElement("div");
    toast.className = `toast-card ${type}`;
    toast.style.pointerEvents = "auto";
    toast.style.display = "flex";
    toast.style.alignItems = "center";
    toast.style.gap = "12px";
    toast.style.padding = "12px 20px";
    toast.style.background = "rgba(10, 14, 39, 0.85)";
    toast.style.backdropFilter = "blur(12px)";
    toast.style.borderRadius = "8px";
    toast.style.fontFamily = "'Space Mono', monospace";
    toast.style.fontSize = "12px";
    toast.style.letterSpacing = "0.5px";
    toast.style.boxShadow = "0 4px 20px rgba(0, 0, 0, 0.5)";
    toast.style.transform = "translateX(120%)";
    toast.style.transition = "transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275), opacity 0.3s";
    toast.style.opacity = "0";

    // Set colored border and indicator based on type
    let color = "var(--primary)"; // Info default (cyan)
    let icon = "◆";
    if (type === "success") {
      color = "var(--success)";
      icon = "✓";
    } else if (type === "warning") {
      color = "var(--accent)";
      icon = "⚠";
    } else if (type === "error") {
      color = "var(--secondary)";
      icon = "❌";
    }

    toast.style.borderLeft = `3px solid ${color}`;
    toast.style.color = "var(--text-primary)";

    toast.innerHTML = `
      <span style="color: ${color}; font-weight: bold; font-size: 14px;">${icon}</span>
      <span style="flex-grow: 1;">${message}</span>
    `;

    this.container.appendChild(toast);

    // Trigger sliding animation
    requestAnimationFrame(() => {
      toast.style.transform = "translateX(0)";
      toast.style.opacity = "1";
    });

    // Remove toast after duration
    setTimeout(() => {
      toast.style.transform = "translateX(120%)";
      toast.style.opacity = "0";
      setTimeout(() => {
        toast.remove();
      }, 300);
    }, duration);
  }
}

// Instantiate globally
window.jarvisToast = new JarvisToast();
