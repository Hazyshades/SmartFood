export function PhonePreview() {
  return (
    <main className="preview-page">
      <div className="phone-frame" aria-label="SmartFood mobile preview">
        <div className="phone-speaker" />
        <div className="phone-screen">
          <iframe title="SmartFood mobile" src="/?embed=1" />
        </div>
      </div>
    </main>
  );
}
