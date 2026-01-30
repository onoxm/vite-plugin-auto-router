import { useLoaderData } from "react-router";

export default () => {
  const { params } = useLoaderData();
  return <h1>This is user page has id: {params.id}</h1>;
};
