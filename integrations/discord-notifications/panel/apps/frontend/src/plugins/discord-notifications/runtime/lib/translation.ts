import { useTranslation } from "react-i18next";
import { NAMESPACE } from "../../contracts/types";
export const useDiscordTranslation = () =>
  useTranslation(NAMESPACE, { keyPrefix: undefined });
