const mongoose = require('mongoose');

const carSpecificationsSchema = new mongoose.Schema({
  transmissionTypes: [{
    type: String,
    trim: true,
    unique: true
  }],
  fuelTypes: [{
    type: String,
    trim: true,
    unique: true
  }]
}, {
  timestamps: true
});

// Default values - ensure these exist on startup
carSpecificationsSchema.statics.ensureDefaults = async function() {
  const defaultSpecs = await this.findOne({});
  
  if (!defaultSpecs) {
    await this.create({
      transmissionTypes: ['Manual', 'Automatic', 'CVT', 'Semi-Automatic'],
      fuelTypes: ['Gasoline', 'Diesel', 'Electric', 'Hybrid', 'Plug-in Hybrid', 'Compressed Natural Gas']
    });
  }
};

// Add a new transmission type if it doesn't exist (atomic operation)
carSpecificationsSchema.statics.addTransmissionType = async function(type) {
  // First ensure a document exists
  await this.findOneAndUpdate(
    {},
    {
      $setOnInsert: {
        transmissionTypes: ['Manual', 'Automatic', 'CVT', 'Semi-Automatic'],
        fuelTypes: ['Gasoline', 'Diesel', 'Electric', 'Hybrid', 'Plug-in Hybrid', 'Compressed Natural Gas']
      }
    },
    { upsert: true, new: true }
  );
  
  // Use atomic $addToSet to add the type only if it doesn't exist
  const result = await this.findOneAndUpdate(
    { transmissionTypes: { $ne: type } }, // Only update if type doesn't exist
    { $addToSet: { transmissionTypes: type } }, // Add to set (no duplicates)
    { new: true }
  );
  
  return result !== null; // Returns true if document was updated, false if type already existed
};

// Add a new fuel type if it doesn't exist (atomic operation)
carSpecificationsSchema.statics.addFuelType = async function(type) {
  // First ensure a document exists
  await this.findOneAndUpdate(
    {},
    {
      $setOnInsert: {
        transmissionTypes: ['Manual', 'Automatic', 'CVT', 'Semi-Automatic'],
        fuelTypes: ['Gasoline', 'Diesel', 'Electric', 'Hybrid', 'Plug-in Hybrid', 'Compressed Natural Gas']
      }
    },
    { upsert: true, new: true }
  );
  
  // Use atomic $addToSet to add the type only if it doesn't exist
  const result = await this.findOneAndUpdate(
    { fuelTypes: { $ne: type } }, // Only update if type doesn't exist
    { $addToSet: { fuelTypes: type } }, // Add to set (no duplicates)
    { new: true }
  );
  
  return result !== null; // Returns true if document was updated, false if type already existed
};

// Remove a transmission type (atomic operation)
carSpecificationsSchema.statics.removeTransmissionType = async function(type) {
  const result = await this.findOneAndUpdate(
    { transmissionTypes: type }, // Only update if type exists
    { $pull: { transmissionTypes: type } }, // Remove from array
    { new: true }
  );
  
  return result !== null; // Returns true if document was updated, false if type didn't exist
};

// Remove a fuel type (atomic operation)
carSpecificationsSchema.statics.removeFuelType = async function(type) {
  const result = await this.findOneAndUpdate(
    { fuelTypes: type }, // Only update if type exists
    { $pull: { fuelTypes: type } }, // Remove from array
    { new: true }
  );
  
  return result !== null; // Returns true if document was updated, false if type didn't exist
};

// Get all specification options
carSpecificationsSchema.statics.getAllSpecs = async function() {
  const specs = await this.findOne({}) || await this.create({
    transmissionTypes: ['Manual', 'Automatic', 'CVT', 'Semi-Automatic'],
    fuelTypes: ['Gasoline', 'Diesel', 'Electric', 'Hybrid', 'Plug-in Hybrid', 'Compressed Natural Gas']
  });
  
  return {
    transmissionTypes: specs.transmissionTypes,
    fuelTypes: specs.fuelTypes
  };
};

module.exports = mongoose.model('CarSpecifications', carSpecificationsSchema);
