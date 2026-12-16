import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Order, SiteSettings } from "@/types/database";

function asciiSafe(input: string): string {
  return input.replace(/[^\x20-\x7E]/g, " ");
}

export async function generateOrderInvoicePdf(
  order: Order,
  settings: SiteSettings
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const navy = rgb(0.06, 0.14, 0.26);
  const muted = rgb(0.35, 0.4, 0.48);
  const lineColor = rgb(0.85, 0.8, 0.72);

  let y = 795;
  const left = 48;
  const right = 547;

  // Header Banner
  page.drawRectangle({
    x: left,
    y: y - 46,
    width: right - left,
    height: 54,
    color: navy,
  });

  page.drawText(asciiSafe(settings.brand_name.toUpperCase()), {
    x: left + 16,
    y: y - 16,
    size: 16,
    font: fontBold,
    color: rgb(1, 1, 1),
  });

  page.drawText("TAX / RETAIL INVOICE", {
    x: right - 155,
    y: y - 16,
    size: 12,
    font: fontBold,
    color: rgb(0.95, 0.9, 0.8),
  });

  page.drawText(asciiSafe(settings.address), {
    x: left + 16,
    y: y - 34,
    size: 9,
    font: fontRegular,
    color: rgb(0.9, 0.9, 0.9),
  });

  y -= 78;

  // Order Metadata & Customer Shipping Address
  const addr = order.shipping_address_snapshot;
  page.drawText(`Invoice / Order No: ${order.order_number}`, {
    x: left,
    y,
    size: 11,
    font: fontBold,
    color: navy,
  });
  page.drawText(
    `Date: ${new Date(order.created_at).toLocaleDateString("en-IN")}`,
    {
      x: right - 140,
      y,
      size: 10,
      font: fontRegular,
      color: navy,
    }
  );

  y -= 18;
  page.drawText(`Payment Status: ${order.payment_status.toUpperCase()}`, {
    x: left,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });
  page.drawText(`Order Status: ${order.status.replace("_", " ").toUpperCase()}`, {
    x: right - 140,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  y -= 28;
  page.drawText("BILL TO / SHIP TO:", {
    x: left,
    y,
    size: 9,
    font: fontBold,
    color: muted,
  });
  y -= 14;
  page.drawText(asciiSafe(addr.full_name), {
    x: left,
    y,
    size: 10,
    font: fontBold,
    color: navy,
  });
  y -= 13;
  page.drawText(
    asciiSafe(
      `${addr.address_line1}${addr.address_line2 ? `, ${addr.address_line2}` : ""}`
    ),
    { x: left, y, size: 9.5, font: fontRegular, color: navy }
  );
  y -= 13;
  page.drawText(
    asciiSafe(`${addr.city}, ${addr.state} - ${addr.pin_code}`),
    { x: left, y, size: 9.5, font: fontRegular, color: navy }
  );
  y -= 13;
  page.drawText(asciiSafe(`Phone: ${addr.phone} | Email: ${addr.email}`), {
    x: left,
    y,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  y -= 26;

  // Table Header
  page.drawRectangle({
    x: left,
    y: y - 6,
    width: right - left,
    height: 22,
    color: rgb(0.96, 0.94, 0.9),
  });
  page.drawText("Item Description", { x: left + 8, y, size: 9.5, font: fontBold, color: navy });
  page.drawText("Qty", { x: 350, y, size: 9.5, font: fontBold, color: navy });
  page.drawText("Unit (INR)", { x: 400, y, size: 9.5, font: fontBold, color: navy });
  page.drawText("Total (INR)", { x: 478, y, size: 9.5, font: fontBold, color: navy });

  y -= 24;

  const items = order.order_items ?? [];
  for (const item of items) {
    if (y < 140) break;
    const title = asciiSafe(item.title_snapshot).slice(0, 52);
    page.drawText(title, { x: left + 8, y, size: 9.5, font: fontRegular, color: navy });
    page.drawText(String(item.quantity), { x: 355, y, size: 9.5, font: fontRegular, color: navy });
    page.drawText(Number(item.unit_price).toFixed(2), {
      x: 400,
      y,
      size: 9.5,
      font: fontRegular,
      color: navy,
    });
    page.drawText(Number(item.line_total).toFixed(2), {
      x: 478,
      y,
      size: 9.5,
      font: fontRegular,
      color: navy,
    });

    page.drawLine({
      start: { x: left, y: y - 7 },
      end: { x: right, y: y - 7 },
      thickness: 0.5,
      color: lineColor,
    });
    y -= 22;
  }

  y -= 10;

  // Totals Summary
  const drawTotalRow = (label: string, val: string, bold = false) => {
    page.drawText(label, {
      x: 365,
      y,
      size: bold ? 11 : 9.5,
      font: bold ? fontBold : fontRegular,
      color: navy,
    });
    page.drawText(val, {
      x: 475,
      y,
      size: bold ? 11 : 9.5,
      font: bold ? fontBold : fontRegular,
      color: navy,
    });
    y -= 17;
  };

  drawTotalRow("Subtotal:", `INR ${Number(order.subtotal).toFixed(2)}`);
  if (Number(order.discount_amount) > 0) {
    drawTotalRow("Discount:", `- INR ${Number(order.discount_amount).toFixed(2)}`);
  }
  drawTotalRow("Shipping:", `INR ${Number(order.shipping_charges).toFixed(2)}`);
  drawTotalRow("GST / Tax:", `INR ${Number(order.tax_amount).toFixed(2)}`);
  page.drawLine({
    start: { x: 360, y: y + 8 },
    end: { x: right, y: y + 8 },
    thickness: 1,
    color: navy,
  });
  drawTotalRow("Grand Total:", `INR ${Number(order.total_amount).toFixed(2)}`, true);

  // Footer
  page.drawText(
    asciiSafe(
      `Thank you for ordering from ${settings.brand_name}. Support: ${settings.support_email}`
    ),
    {
      x: left,
      y: 48,
      size: 8.5,
      font: fontRegular,
      color: muted,
    }
  );

  return doc.save();
}
