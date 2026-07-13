export function NovelSerialPreview({ count }: { count: number }) {
  return (
    <span className="novel-folder-preview novel-serial-preview" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <span key={index}>{index < count ? index + 1 : ""}</span>
      ))}
    </span>
  );
}
