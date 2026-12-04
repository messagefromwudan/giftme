import { connection } from "next/server";
import { editionStocks } from "@/lib/orders";
import { errorResponse, json } from "@/lib/http";

// Live stock of the limited editions, for the box page, the box card and the home banner
// ("au mai rămas X din 50"). Display only: the order itself is checked again on the server.
// Cached by the CDN for a few seconds, so a busy page doesn't query the database on every view.
export async function GET() {
  await connection();
  try {
    const editions = await editionStocks();
    return json({ editions }, 200, { "Cache-Control": "public, max-age=0, s-maxage=10, stale-while-revalidate=30" });
  } catch (e) {
    return errorResponse(e);
  }
}
