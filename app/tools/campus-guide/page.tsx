import { permanentRedirect } from "next/navigation";

export default function CampusGuideRedirectPage() {
  permanentRedirect("/tools/seu-hub?tab=campus");
}
