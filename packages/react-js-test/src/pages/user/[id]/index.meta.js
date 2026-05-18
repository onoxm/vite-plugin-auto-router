export default {
  action: async function () {
    const abc = () => {}
    return abc()
  },
  loader: async ({ params }) => await { params }
}
