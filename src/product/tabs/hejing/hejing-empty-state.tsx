import { useProductCopy } from '../../i18n/copy.ts';

// @nimi-authority: rule.shijing.ia.r009
export function HeJingRelationshipTypeEmpty({
  typeLabel,
  onCreate,
}: {
  readonly typeLabel: string;
  readonly onCreate: () => void;
}) {
  const copy = useProductCopy().hejingSurface;
  return (
    <section className="shijing-hejing__category-empty">
      <h1>{copy.emptyTypeTitle(typeLabel)}</h1>
      <p>{copy.emptyTypeBody(typeLabel)}</p>
      <button type="button" className="shijing-hejing__head-action is-solid" onClick={onCreate}>
        {copy.addPersonDialogTitle}
      </button>
    </section>
  );
}
