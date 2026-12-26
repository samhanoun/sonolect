import {
  TEXT_SIZES,
  THEMES,
  changeAppearance,
  useAppearance,
} from "../appearance";
import { useT } from "../i18n";
import "../styles/appearance.css";

/** The theme of the studio and the size of its texts. */
export function StudioAppearance() {
  const t = useT();
  const { theme, textSize } = useAppearance();
  return (
    <section className="studio-card" aria-labelledby="look-settings">
      <h3 id="look-settings">{t("studio.look.title")}</h3>
      <p className="studio-muted">{t("studio.look.hint")}</p>
      <p className="studio-look-question" id="look-theme">
        {t("studio.look.theme")}
      </p>
      <div
        className="studio-choices studio-look-themes"
        role="radiogroup"
        aria-labelledby="look-theme"
      >
        {THEMES.map((choice) => (
          <label key={choice} className="studio-choice">
            <input
              type="radio"
              name="look-theme"
              checked={theme === choice}
              onChange={() => changeAppearance({ theme: choice })}
            />
            <span className="studio-look-picture" aria-hidden="true">
              {choice !== "light" && <i className="dark" />}
              {choice !== "dark" && <i className="light" />}
            </span>
            <strong>{t(`studio.look.${choice}`)}</strong>
          </label>
        ))}
      </div>
      <p className="studio-look-question" id="look-size">
        {t("studio.look.size")}
      </p>
      <div
        className="studio-choices studio-look-sizes"
        role="radiogroup"
        aria-labelledby="look-size"
      >
        {TEXT_SIZES.map((choice) => (
          <label key={choice} className="studio-choice">
            <input
              type="radio"
              name="look-size"
              checked={textSize === choice}
              onChange={() => changeAppearance({ textSize: choice })}
            />
            <span data-size={choice} aria-hidden="true">
              Aa
            </span>
            <strong>
              {t(`studio.look.size.${choice}`)}{" "}
              <small>
                {(choice / 100).toLocaleString(t.locale, { style: "percent" })}
              </small>
            </strong>
          </label>
        ))}
      </div>
    </section>
  );
}
