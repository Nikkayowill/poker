import { BrowserOnly } from "@/components/shell/browser-only";
import { STACKCHIPS_ORIGIN } from "@/lib/stackacres/site";

export function StackAcresCookieNotice({ farmSite }: { farmSite: boolean }) {
  return (
    <BrowserOnly>
      <p className="sa-cookie-notice">
        Essential cookies keep you signed in. This browser also stores game settings and farm data.{" "}
        <a href={farmSite ? `${STACKCHIPS_ORIGIN}/legal/privacy` : "/legal/privacy"}>Privacy policy</a>
      </p>
    </BrowserOnly>
  );
}
