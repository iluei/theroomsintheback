import logo from "./meg-logo.png";
import "./notice.css";

export interface News { title: string; body: string }

export function Notice({ title, body }: News) {
  return (
    <div role="status" className="meg">
      <img src={logo} alt="M.E.G." />
      <div><b>{title}</b><span>{body}</span></div>
    </div>
  );
}
