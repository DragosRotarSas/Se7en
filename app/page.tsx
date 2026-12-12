import HealthCheck from "./health-check";

export default function Home() {
  return (
    <main>
      <small>Next.js / TypeScript</small>
      <h1>Hello, world.</h1>
      <p>Edit <code>app/page.tsx</code> to make this page yours.</p>
      <HealthCheck />
    </main>
  );
}
