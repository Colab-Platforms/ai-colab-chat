/**
 * Fonts for the marketing pages. The icon font is subset with icon_names: the full
 * Material Symbols set is about 3 MB. A new <Ms name="..."> must be added to ICONS,
 * otherwise it shows as plain text. Google requires the list in alphabetical order.
 */
const ICONS = [
  "account_balance", "add", "admin_panel_settings", "arrow_downward", "arrow_forward", "arrow_upward", "article", "auto_awesome",
  "badge", "balance", "block", "campaign", "chat", "chat_bubble", "check", "check_circle",
  "chevron_right", "code", "credit_card", "description", "docs", "edit_square", "email", "event_repeat",
  "expand_more", "folder", "forum", "gavel", "graphic_eq", "image", "inventory_2", "ios_share",
  "keyboard_return", "left_panel_close", "light", "lock", "mail", "menu", "mic", "more_horiz",
  "movie", "north_east", "notifications", "person", "phone", "picture_as_pdf", "public", "receipt_long",
  "resize", "savings", "search", "security", "select", "shield_lock", "slideshow", "smart_toy",
  "star", "start", "support_agent", "swap_horiz", "tab", "table_chart", "toggle_on", "transform",
  "translate", "travel_explore", "trending_up", "tune", "unfold_more", "uppercase", "view_column", "web",
];

export const TEXT_FONT_URL =
  "https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap";

export const ICON_FONT_URL = `https://fonts.googleapis.com/css2?family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,300..500,0..1,0&icon_names=${ICONS.join(",")}&display=block`;
