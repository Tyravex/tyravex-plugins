import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
export function Details() {
  const { t } = useTranslation("plugin.tyravex.auth-discord");
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-secondary">{t("help")}</p>
      <Link
        className="text-primary"
        to="/admin/settings/accounts/login-methods"
      >
        {t("configure")}
      </Link>
    </div>
  );
}
