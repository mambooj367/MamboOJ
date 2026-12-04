//go:build cgo && webkitgtk

#include <gtk/gtk.h>
#include <webkit2/webkit2.h>

static const char *download_page = "https://mambooj.io.vn/#/tools";

typedef struct {
    GtkWindow *window;
    char *local_prefix;
    char *blob_prefix;
} Launcher;

static void show_error(GtkWindow *window, const char *message) {
    GtkWidget *dialog = gtk_message_dialog_new(window, GTK_DIALOG_MODAL,
        GTK_MESSAGE_ERROR, GTK_BUTTONS_CLOSE, "%s", message);
    gtk_dialog_run(GTK_DIALOG(dialog));
    gtk_widget_destroy(dialog);
}

static gboolean decide_navigation(WebKitWebView *view, WebKitPolicyDecision *policy,
                                  WebKitPolicyDecisionType type, Launcher *launcher) {
    if (type == WEBKIT_POLICY_DECISION_TYPE_RESPONSE)
        return FALSE;

    WebKitNavigationAction *action = webkit_navigation_policy_decision_get_navigation_action(
        WEBKIT_NAVIGATION_POLICY_DECISION(policy));
    WebKitURIRequest *request = webkit_navigation_action_get_request(action);
    const char *uri = webkit_uri_request_get_uri(request);
    gboolean local = g_str_has_prefix(uri, launcher->local_prefix) ||
                     g_str_has_prefix(uri, launcher->blob_prefix);
    if (type == WEBKIT_POLICY_DECISION_TYPE_NAVIGATION_ACTION && local)
        return FALSE;

    webkit_policy_decision_ignore(policy);
    if (g_strcmp0(uri, download_page) == 0 && webkit_navigation_action_is_user_gesture(action)) {
        GError *error = NULL;
        if (!gtk_show_uri_on_window(launcher->window, download_page, GDK_CURRENT_TIME, &error)) {
            show_error(launcher->window, error->message);
            g_error_free(error);
        }
    }
    return TRUE;
}

static gboolean deny_permission(WebKitWebView *view, WebKitPermissionRequest *request, gpointer data) {
    webkit_permission_request_deny(request);
    return TRUE;
}

static gboolean choose_download(WebKitDownload *download, const char *suggested, Launcher *launcher) {
    GtkFileChooserNative *dialog = gtk_file_chooser_native_new("Save file", launcher->window,
        GTK_FILE_CHOOSER_ACTION_SAVE, "_Save", "_Cancel");
    GtkFileChooser *chooser = GTK_FILE_CHOOSER(dialog);
    gtk_native_dialog_set_modal(GTK_NATIVE_DIALOG(dialog), TRUE);
    gtk_file_chooser_set_do_overwrite_confirmation(chooser, TRUE);
    const char *folder = g_get_user_special_dir(G_USER_DIRECTORY_DOWNLOAD);
    if (folder)
        gtk_file_chooser_set_current_folder(chooser, folder);
    char *filename = g_path_get_basename(suggested && *suggested ? suggested : "download");
    gtk_file_chooser_set_current_name(chooser, filename);
    g_free(filename);

    if (gtk_native_dialog_run(GTK_NATIVE_DIALOG(dialog)) == GTK_RESPONSE_ACCEPT) {
        char *destination = gtk_file_chooser_get_uri(chooser);
        if (destination && g_str_has_prefix(destination, "file:///")) {
            // The file chooser confirms an overwrite before returning ACCEPT.
            webkit_download_set_allow_overwrite(download, TRUE);
            webkit_download_set_destination(download, destination);
        } else {
            webkit_download_cancel(download);
        }
        g_free(destination);
    } else {
        webkit_download_cancel(download);
    }
    g_object_unref(dialog);
    return TRUE;
}

static void download_failed(WebKitDownload *download, GError *error, Launcher *launcher) {
    if (!g_error_matches(error, WEBKIT_DOWNLOAD_ERROR, WEBKIT_DOWNLOAD_ERROR_CANCELLED_BY_USER))
        show_error(launcher->window, error->message);
}

static void download_started(WebKitWebContext *context, WebKitDownload *download, Launcher *launcher) {
    const char *uri = webkit_uri_request_get_uri(webkit_download_get_request(download));
    if (!g_str_has_prefix(uri, launcher->local_prefix) && !g_str_has_prefix(uri, launcher->blob_prefix)) {
        webkit_download_cancel(download);
        return;
    }
    g_signal_connect(download, "decide-destination", G_CALLBACK(choose_download), launcher);
    g_signal_connect(download, "failed", G_CALLBACK(download_failed), launcher);
}

static void set_window_icon(GtkWindow *window, const void *icon, size_t icon_size) {
    GInputStream *stream = g_memory_input_stream_new_from_data(icon, icon_size, NULL);
    GdkPixbuf *pixbuf = gdk_pixbuf_new_from_stream(stream, NULL, NULL);
    if (pixbuf) {
        gtk_window_set_icon(window, pixbuf);
        g_object_unref(pixbuf);
    }
    g_object_unref(stream);
}

int run_linux_window(const char *origin, const char *data_path, const char *cache_path,
                     const void *icon, size_t icon_size) {
    g_set_prgname("mambooj-utilities");
    g_set_application_name("MamboOJ Utilities");
    if (!gtk_init_check(NULL, NULL))
        return 1;

    Launcher launcher = {
        GTK_WINDOW(gtk_window_new(GTK_WINDOW_TOPLEVEL)),
        g_strconcat(origin, "/", NULL),
        g_strconcat("blob:", origin, "/", NULL),
    };
    gtk_window_set_title(launcher.window, "MamboOJ Utilities");
    gtk_window_set_default_size(launcher.window, 1320, 850);
    gtk_window_set_position(launcher.window, GTK_WIN_POS_CENTER);
    set_window_icon(launcher.window, icon, icon_size);
    g_signal_connect(launcher.window, "destroy", G_CALLBACK(gtk_main_quit), NULL);

    WebKitWebsiteDataManager *profile = webkit_website_data_manager_new(
        "base-data-directory", data_path, "base-cache-directory", cache_path, NULL);
    WebKitWebContext *context = webkit_web_context_new_with_website_data_manager(profile);
    WebKitCookieManager *cookies = webkit_web_context_get_cookie_manager(context);
    char *cookie_path = g_build_filename(data_path, "cookies.sqlite", NULL);
    webkit_cookie_manager_set_persistent_storage(cookies, cookie_path, WEBKIT_COOKIE_PERSISTENT_STORAGE_SQLITE);
    g_free(cookie_path);
    g_object_unref(profile);

    WebKitWebView *view = WEBKIT_WEB_VIEW(webkit_web_view_new_with_context(context));
    GdkRGBA background = {0.067, 0.059, 0.106, 1.0};
    webkit_web_view_set_background_color(view, &background);
    WebKitUserContentManager *content = webkit_web_view_get_user_content_manager(view);
    const char *script = "Object.defineProperty(window, 'mamboDistribution', {value: 'linux'});";
    const char *patterns[] = {NULL, NULL};
    patterns[0] = g_strconcat(launcher.local_prefix, "*", NULL);
    WebKitUserScript *distribution = webkit_user_script_new(script, WEBKIT_USER_CONTENT_INJECT_TOP_FRAME,
        WEBKIT_USER_SCRIPT_INJECT_AT_DOCUMENT_START, patterns, NULL);
    webkit_user_content_manager_add_script(content, distribution);
    webkit_user_script_unref(distribution);
    g_free((char *)patterns[0]);

    g_signal_connect(view, "decide-policy", G_CALLBACK(decide_navigation), &launcher);
    g_signal_connect(view, "permission-request", G_CALLBACK(deny_permission), NULL);
    g_signal_connect(context, "download-started", G_CALLBACK(download_started), &launcher);
    gtk_container_add(GTK_CONTAINER(launcher.window), GTK_WIDGET(view));
    webkit_web_view_load_uri(view, launcher.local_prefix);
    gtk_widget_show_all(GTK_WIDGET(launcher.window));
    gtk_main();

    g_signal_handlers_disconnect_by_data(context, &launcher);
    g_object_unref(context);
    g_free(launcher.local_prefix);
    g_free(launcher.blob_prefix);
    return 0;
}
