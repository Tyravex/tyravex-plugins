import { Bell } from "lucide-react";
import { renderMessage, validateTemplate } from "../../contracts/template";
import type { Connection, DiscordEvent } from "../../contracts/types";
import { useDiscordTranslation } from "../lib/translation";
function DiscordText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
        part.startsWith("**") ? (
          <strong key={i}>{part.slice(2, -2)}</strong>
        ) : part.startsWith("`") ? (
          <code key={i} className="rounded bg-black/25 px-1">
            {part.slice(1, -1)}
          </code>
        ) : (
          part.replace(/\\([\\`*_~|<>@])/g, "$1")
        ),
      )}
    </>
  );
}
export function MessagePreview({
  connection,
  event,
  panelName = "Tyravex",
}: {
  connection: Connection;
  event: DiscordEvent;
  panelName?: string;
}) {
  const { t } = useDiscordTranslation();
  if (!validateTemplate(connection.template))
    return (
      <p
        role="alert"
        className="rounded-xl border border-status-warning/30 p-4 text-status-warning"
      >
        {t("templateInvalid")}
      </p>
    );
  const message = renderMessage(
      connection.template,
      event,
      connection.language,
      panelName,
    ),
    embed = message.embeds[0];
  return (
    <div
      data-testid="discord-message-preview"
      className="min-w-0 rounded-2xl border border-border-subtle bg-[#25262b] p-4 text-[#dbdee1]"
    >
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/20 text-primary">
          {message.avatar_url ? (
            <img
              src={message.avatar_url}
              alt=""
              referrerPolicy="no-referrer"
              className="size-full object-cover"
            />
          ) : (
            <Bell size={20} aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="break-all font-semibold text-white">
              {message.username}
            </span>
            <span className="rounded bg-[#5865f2] px-1 text-[10px] font-semibold text-white">
              APP
            </span>
          </div>
          {message.content && (
            <p className="mb-2 whitespace-pre-wrap break-words text-sm">
              <DiscordText text={message.content} />
            </p>
          )}
          <article
            className="overflow-hidden rounded-lg border-l-4 bg-[#1e1f22] p-3"
            style={{
              borderLeftColor: "#" + embed.color.toString(16).padStart(6, "0"),
            }}
          >
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="whitespace-pre-wrap break-words font-semibold text-white">
                  <DiscordText text={embed.title} />
                </h3>
                {embed.description && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                    <DiscordText text={embed.description} />
                  </p>
                )}
              </div>
              {embed.thumbnail && (
                <img
                  src={embed.thumbnail.url}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="size-16 shrink-0 rounded-lg object-cover"
                />
              )}
            </div>
            <dl className="mt-3 grid gap-3 sm:grid-cols-2">
              {embed.fields.map((field) => (
                <div key={field.name} className="min-w-0">
                  <dt className="text-xs font-semibold text-white">
                    {field.name}
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap break-words text-xs">
                    <DiscordText text={field.value} />
                  </dd>
                </div>
              ))}
            </dl>
            {embed.image && (
              <img
                src={embed.image.url}
                alt=""
                referrerPolicy="no-referrer"
                className="mt-3 max-h-52 w-full rounded-lg object-cover"
              />
            )}
            <p className="mt-3 whitespace-pre-wrap break-words text-[11px] text-[#b5bac1]">
              {embed.footer.text}
              {embed.timestamp && (
                <>
                  {embed.footer.text ? " · " : ""}
                  {new Date(embed.timestamp).toLocaleString(
                    connection.language,
                  )}
                </>
              )}
            </p>
          </article>
        </div>
      </div>
    </div>
  );
}
