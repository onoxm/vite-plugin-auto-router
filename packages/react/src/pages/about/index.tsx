import { routes } from "@/router";
import { Outlet } from "react-router";

export default () => {
  console.log(routes);

  return (
    <>
      <h1>This is about page</h1>

      <Outlet />
    </>
  );
};
