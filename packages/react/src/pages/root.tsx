import { Outlet } from "react-router";

export default () => {
  return (
    <>
      <h1>this is root</h1>

      <Outlet />
    </>
  );
};
