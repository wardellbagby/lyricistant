#import <Capacitor/Capacitor.h>

CAP_PLUGIN(CloudSyncPlugin, "CloudSync",
    CAP_PLUGIN_METHOD(isAvailable, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(fetchChanges, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(push, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(remove, CAPPluginReturnPromise);
    CAP_PLUGIN_METHOD(setModified, CAPPluginReturnPromise);
)
