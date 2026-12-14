import type userEvent from '@testing-library/user-event';

/** Picks a country in a CountryPicker by typing in its search box and pressing Enter (the first match wins). */
export async function chooseCountry(
  user: ReturnType<typeof userEvent.setup>,
  input: HTMLElement,
  text: string,
) {
  await user.click(input);
  await user.clear(input);
  await user.type(input, text);
  await user.keyboard('{Enter}');
}
