-- Keeps a profile in step when its owner changes their name or email. The API can only read
-- profiles, and stays that way: the change is made through Supabase Auth and copied here.
CREATE FUNCTION public.handle_auth_user_changed() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.profiles SET
    name = left(coalesce(nullif(btrim(NEW.raw_user_meta_data ->> 'name'), ''), name), 100),
    email = lower(NEW.email)
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.handle_auth_user_changed() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
CREATE TRIGGER on_auth_user_changed
  AFTER UPDATE OF email, raw_user_meta_data ON auth.users
  FOR EACH ROW
  WHEN (
    OLD.email IS DISTINCT FROM NEW.email
    OR OLD.raw_user_meta_data ->> 'name' IS DISTINCT FROM NEW.raw_user_meta_data ->> 'name'
  )
  EXECUTE FUNCTION public.handle_auth_user_changed();
